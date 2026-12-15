import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

vi.mock("@/lib/auth/principal", () => ({ resolvePrincipal: vi.fn() }));
vi.mock("@/features/media/media.service", () => ({
  saveMedia: vi.fn(),
  getMediaDownload: vi.fn(),
  deleteMedia: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

import { POST } from "@/app/api/upload/route";
import { DELETE, GET } from "@/app/api/upload/[key]/route";
import { resolvePrincipal } from "@/lib/auth/principal";
import { deleteMedia, getMediaDownload, saveMedia } from "@/features/media/media.service";

const principal = { id: "USR_EDITOR", role: "content_editor" as const };

function multipart(fields: Record<string, string | File>): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return new Request("http://localhost/api/upload", {
    method: "POST",
    headers: { origin: "http://localhost" },
    body: form,
  });
}

function context(key: string) {
  return { params: Promise.resolve({ key }) };
}

beforeEach(() => {
  vi.mocked(resolvePrincipal).mockReset();
  vi.mocked(resolvePrincipal).mockResolvedValue(principal);
  vi.mocked(saveMedia).mockReset();
  vi.mocked(getMediaDownload).mockReset();
  vi.mocked(deleteMedia).mockReset();
});

describe("POST /api/upload", () => {
  it("returns 401 when there is no valid session", async () => {
    vi.mocked(resolvePrincipal).mockRejectedValue(new UnauthorizedError());
    const response = await POST(multipart({ folder: "products", file: new File(["x"], "a.png", { type: "image/png" }) }));
    expect(response.status).toBe(401);
  });

  it("rejects non-multipart requests with 415", async () => {
    const request = new Request("http://localhost/api/upload", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: "{}",
    });
    const response = await POST(request);
    expect(response.status).toBe(415);
  });

  it("requires both a file and folder", async () => {
    const response = await POST(multipart({ folder: "products" }));
    expect(response.status).toBe(400);
  });

  it("stores a valid upload and returns 201", async () => {
    vi.mocked(saveMedia).mockResolvedValue({
      id: "MED_1",
      key: "products/x.png",
      url: "https://cdn.example/products/x.png",
      visibility: "public",
      folder: "products",
      mimeType: "image/png",
      sizeBytes: 4,
      originalFileName: "a.png",
      createdAt: "2026-12-12T10:00:00.000Z",
    });

    const response = await POST(
      multipart({ folder: "products", file: new File(["bytes"], "a.png", { type: "image/png" }) }),
    );
    const body = (await response.json()) as { ok: boolean; media: { id: string } };

    expect(response.status).toBe(201);
    expect(body.ok).toBe(true);
    expect(body.media.id).toBe("MED_1");
    expect(saveMedia).toHaveBeenCalledWith(principal, expect.objectContaining({ folder: "products" }));
  });

  it("maps authorisation failures to 403", async () => {
    vi.mocked(saveMedia).mockRejectedValue(new ForbiddenError("nope"));
    const response = await POST(
      multipart({ folder: "products", file: new File(["x"], "a.png", { type: "image/png" }) }),
    );
    expect(response.status).toBe(403);
  });
});

describe("GET /api/upload/[key]", () => {
  it("returns a download URL for the requested asset", async () => {
    vi.mocked(getMediaDownload).mockResolvedValue({
      url: "https://cdn.example/products/x.png",
      signed: false,
      media: {
        id: "MED_1",
        key: "products/x.png",
        visibility: "public",
        folder: "products",
        mimeType: "image/png",
        sizeBytes: 4,
        originalFileName: "a.png",
        createdAt: "2026-12-12T10:00:00.000Z",
      },
    });

    const response = await GET(new Request("http://localhost/api/upload/MED_1"), context("MED_1"));
    const body = (await response.json()) as { ok: boolean; url: string };
    expect(response.status).toBe(200);
    expect(body.url).toContain("cdn.example");
    expect(getMediaDownload).toHaveBeenCalledWith(principal, "MED_1");
  });

  it("returns 401 without a session", async () => {
    vi.mocked(resolvePrincipal).mockRejectedValue(new UnauthorizedError());
    const response = await GET(new Request("http://localhost/api/upload/MED_1"), context("MED_1"));
    expect(response.status).toBe(401);
  });
});

describe("DELETE /api/upload/[key]", () => {
  it("deletes the asset", async () => {
    vi.mocked(deleteMedia).mockResolvedValue({ id: "MED_1", key: "products/x.png" });
    const response = await DELETE(new Request("http://localhost/api/upload/MED_1", {
        method: "DELETE",
        headers: { origin: "http://localhost" },
      }), context("MED_1"));
    const body = (await response.json()) as { ok: boolean; key: string };
    expect(response.status).toBe(200);
    expect(body.key).toBe("products/x.png");
  });

  it("returns 403 when the role cannot delete", async () => {
    vi.mocked(deleteMedia).mockRejectedValue(new ForbiddenError("nope"));
    const response = await DELETE(new Request("http://localhost/api/upload/MED_1", {
        method: "DELETE",
        headers: { origin: "http://localhost" },
      }), context("MED_1"));
    expect(response.status).toBe(403);
  });
});
