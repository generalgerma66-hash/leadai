import { describe, expect, it, vi } from "vitest";

import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Principal } from "@/lib/auth/guards";
import type { SignedUrlOptions, SignedUrlResult } from "@/lib/tigris/storage";
import type { StoredUpload, UploadFileLike } from "@/lib/tigris/upload";

import {
  deleteMedia,
  getMediaDownload,
  listMedia,
  replaceMedia,
  saveMedia,
  type MediaServiceDeps,
} from "@/features/media/media.service";
import type { MediaRow, MediaStore } from "@/features/media/media.types";

const NOW_ISO = "2026-12-12T10:00:00.000Z";
const NOW_MS = Date.parse(NOW_ISO);

const editor: Principal = { id: "USR_EDITOR", role: "content_editor" };
const sales: Principal = { id: "USR_SALES", role: "sales_executive" };
const reviewer: Principal = { id: "USR_REVIEWER", role: "audiologist_reviewer" };

const file: UploadFileLike = {
  name: "photo.jpg",
  type: "image/jpeg",
  size: 12,
  slice: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }),
  arrayBuffer: async () => new ArrayBuffer(12),
};

function stored(overrides: Partial<StoredUpload> = {}): StoredUpload {
  return {
    key: "products/new.jpg",
    bucket: "hearlead",
    folder: "products",
    visibility: "public",
    contentType: "image/jpeg",
    sizeBytes: 12,
    originalFileName: "photo.jpg",
    checksumSha256: "a".repeat(64),
    publicUrl: "https://hearlead.t3.storage.dev/products/new.jpg",
    ...overrides,
  };
}

function mediaRow(overrides: Partial<MediaRow> = {}): MediaRow {
  return {
    id: "MED_OLD",
    storage_key: "products/old.jpg",
    bucket: "hearlead",
    visibility: "public",
    url: "https://hearlead.t3.storage.dev/products/old.jpg",
    original_filename: "old.jpg",
    mime_type: "image/jpeg",
    size_bytes: "10",
    folder: "products",
    checksum_sha256: "x",
    uploaded_by: "USR_EDITOR",
    status: "active",
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    version: 1,
    ...overrides,
  };
}

interface TestStore extends MediaStore {
  rows: MediaRow[];
}

function createStore(initial: MediaRow[] = []): TestStore {
  const rows = initial.map((row) => ({ ...row }));
  return {
    rows,
    async create(row) {
      rows.push({ ...row });
      return row;
    },
    async findById(id) {
      return rows.find((row) => row.id === id);
    },
    async findByKey(key) {
      return rows.find((row) => row.storage_key === key);
    },
    async list() {
      return rows.map((row) => ({ ...row }));
    },
    async archive(id, at) {
      const row = rows.find((entry) => entry.id === id);
      if (!row) throw new Error("missing row");
      row.status = "deleted";
      row.archived_at = at;
      return row;
    },
  };
}

interface TestDeps extends MediaServiceDeps {
  store: TestStore;
  storeObject: (file: UploadFileLike, folder: string) => Promise<StoredUpload>;
  deleteObject: (key: string) => Promise<void>;
  signDownload: (key: string, options?: SignedUrlOptions) => Promise<SignedUrlResult>;
  publicUrl: (key: string) => string;
}

function createDeps(overrides: Partial<TestDeps> = {}): TestDeps {
  const base: TestDeps = {
    store: createStore(),
    storeObject: vi.fn(async () => stored()),
    deleteObject: vi.fn(async () => undefined),
    signDownload: vi.fn(async () => ({ url: "https://signed.example/obj", expiresInSeconds: 300 })),
    publicUrl: vi.fn((key: string) => `https://cdn.example/${key}`),
    now: () => NOW_MS,
    createMediaId: () => "MED_NEW",
  };
  return { ...base, ...overrides };
}

describe("saveMedia", () => {
  it("uploads the file and persists metadata in the Media worksheet", async () => {
    const deps = createDeps();
    const record = await saveMedia(editor, { folder: "products", file }, deps);

    expect(record.id).toBe("MED_NEW");
    expect(record.key).toBe("products/new.jpg");
    expect(record.visibility).toBe("public");
    expect(record.url).toContain("t3.storage.dev");

    expect(deps.store.rows).toHaveLength(1);
    expect(deps.store.rows[0]).toMatchObject({
      storage_key: "products/new.jpg",
      uploaded_by: "USR_EDITOR",
      status: "active",
      folder: "products",
    });
  });

  it("rejects callers without media:write before touching storage", async () => {
    const deps = createDeps();
    await expect(saveMedia(sales, { folder: "products", file }, deps)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(deps.storeObject).not.toHaveBeenCalled();
  });

  it("removes the uploaded object if persisting metadata fails", async () => {
    const store = createStore();
    store.create = async () => {
      throw new Error("sheet unavailable");
    };
    const deps = createDeps({ store });

    await expect(saveMedia(editor, { folder: "products", file }, deps)).rejects.toThrow(
      /sheet unavailable/,
    );
    expect(deps.deleteObject).toHaveBeenCalledWith("products/new.jpg");
  });
});

describe("deleteMedia", () => {
  it("deletes the object and archives metadata", async () => {
    const store = createStore([mediaRow()]);
    const deps = createDeps({ store });

    const result = await deleteMedia(editor, "MED_OLD", deps);
    expect(result).toEqual({ id: "MED_OLD", key: "products/old.jpg" });
    expect(deps.deleteObject).toHaveBeenCalledWith("products/old.jpg");
    expect(store.rows[0]?.status).toBe("deleted");
    expect(store.rows[0]?.archived_at).toBe(NOW_ISO);
  });

  it("throws not found for a missing or already archived asset", async () => {
    const deps = createDeps({ store: createStore() });
    await expect(deleteMedia(editor, "MED_MISSING", deps)).rejects.toBeInstanceOf(NotFoundError);

    const archived = createStore([mediaRow({ status: "deleted" })]);
    await expect(
      deleteMedia(editor, "MED_OLD", createDeps({ store: archived })),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("forbids callers without media:write", async () => {
    const deps = createDeps({ store: createStore([mediaRow()]) });
    await expect(deleteMedia(sales, "MED_OLD", deps)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("getMediaDownload", () => {
  it("returns a public URL for public assets", async () => {
    const deps = createDeps({ store: createStore([mediaRow()]) });
    const result = await getMediaDownload(editor, "MED_OLD", deps);
    expect(result.signed).toBe(false);
    expect(result.url).toContain("t3.storage.dev");
  });

  it("returns a signed URL for private documents", async () => {
    const store = createStore([
      mediaRow({ visibility: "private", url: "", folder: "documents", storage_key: "documents/a.pdf" }),
    ]);
    const deps = createDeps({ store });
    const result = await getMediaDownload(editor, "MED_OLD", deps);
    expect(result.signed).toBe(true);
    expect(result.url).toBe("https://signed.example/obj");
    expect(deps.signDownload).toHaveBeenCalledWith(
      "documents/a.pdf",
      expect.objectContaining({ expiresInSeconds: 300 }),
    );
  });

  it("requires media:read", async () => {
    const deps = createDeps({ store: createStore([mediaRow()]) });
    await expect(getMediaDownload(sales, "MED_OLD", deps)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows read-only reviewers", async () => {
    const deps = createDeps({ store: createStore([mediaRow()]) });
    const result = await getMediaDownload(reviewer, "MED_OLD", deps);
    expect(result.media.id).toBe("MED_OLD");
  });
});

describe("replaceMedia", () => {
  it("uploads a replacement and retires the previous asset", async () => {
    const store = createStore([mediaRow()]);
    const deps = createDeps({ store });

    const record = await replaceMedia(editor, "MED_OLD", { folder: "products", file }, deps);
    expect(record.id).toBe("MED_NEW");
    expect(deps.deleteObject).toHaveBeenCalledWith("products/old.jpg");
    expect(store.rows.find((row) => row.id === "MED_OLD")?.status).toBe("deleted");
  });
});

describe("listMedia", () => {
  it("hides deleted assets and filters by folder", async () => {
    const store = createStore([
      mediaRow({ id: "MED_A", folder: "products" }),
      mediaRow({ id: "MED_B", folder: "brands", storage_key: "brands/b.png" }),
      mediaRow({ id: "MED_C", status: "deleted" }),
    ]);
    const deps = createDeps({ store });

    expect((await listMedia(editor, {}, deps)).map((row) => row.id)).toEqual(["MED_A", "MED_B"]);
    expect((await listMedia(editor, { folder: "brands" }, deps)).map((row) => row.id)).toEqual([
      "MED_B",
    ]);
  });
});
