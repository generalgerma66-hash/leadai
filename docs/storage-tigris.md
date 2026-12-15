# Tigris object storage

HearLead AI stores all uploaded media (product images, brand logos, blog images,
brochures and private customer documents) in a single **Tigris** bucket through
the S3-compatible API. Metadata lives in the `Media` worksheet; the bytes live in
Tigris.

## 1. Configuration

Set these server-only variables (never `NEXT_PUBLIC_*`):

| Variable | Required | Notes |
| --- | --- | --- |
| `TIGRIS_ACCESS_KEY_ID` | yes | S3 access key |
| `TIGRIS_SECRET_ACCESS_KEY` | yes | S3 secret key |
| `TIGRIS_BUCKET_NAME` | yes | Single bucket for all uploads |
| `TIGRIS_ENDPOINT` | no | Default `https://t3.storage.dev` |
| `TIGRIS_REGION` | no | Default `auto` |
| `TIGRIS_PUBLIC_URL_BASE` | no | CDN origin for public assets; derived from the endpoint when empty |
| `TIGRIS_FORCE_PATH_STYLE` | no | `true` for endpoints without wildcard DNS |
| `TIGRIS_BUCKET_PUBLIC` / `TIGRIS_BUCKET_PRIVATE` | no | Legacy split-bucket names, unused by default |

The client is created lazily (`src/lib/tigris/client.ts`), so builds and type
checks do not need credentials. Credentials are only read when an upload or
download runs.

## 2. Bucket setup

1. Create one private bucket (e.g. `hearlead`) in the Tigris console.
2. Create an access key scoped to that bucket and both read/write.
3. Allow **anonymous `s3:GetObject` on public prefixes only** so marketing
   assets render without signing:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": "*",
         "Action": "s3:GetObject",
         "Resource": [
           "arn:aws:s3:::hearlead/products/*",
           "arn:aws:s3:::hearlead/brands/*",
           "arn:aws:s3:::hearlead/blogs/*",
           "arn:aws:s3:::hearlead/brochures/*"
         ]
       }
     ]
   }
   ```

   Never grant public read on `documents/` — private documents are only served
   through short-lived signed URLs.

4. No browser CORS rules are needed: uploads are proxied through
   `POST /api/upload`, not sent directly from the browser to Tigris.

## 3. Folders and policy

Every upload is rejected unless its folder is allow-listed. The folder decides
visibility, size limit and accepted types.

| Folder | Visibility | Max size | Types |
| --- | --- | --- | --- |
| `products` | public | 5 MB | JPEG, PNG, WebP, AVIF |
| `brands` | public | 2 MB | JPEG, PNG, WebP, AVIF |
| `blogs` | public | 5 MB | JPEG, PNG, WebP, AVIF |
| `brochures` | public | 15 MB | PDF |
| `documents` | private | 15 MB | PDF |

## 4. Validation and keying

Implemented in `src/lib/tigris/upload.ts`:

- **MIME is derived from bytes**, not the client `Content-Type` (magic-byte
  sniffing for JPEG, PNG, WebP, AVIF, PDF). A mismatch is rejected.
- **Object keys are random ULIDs**: `<folder>/<ULID>.<ext>`. The original
  filename is never used in the key, so path traversal is impossible.
- The original filename is sanitised and stored only as display metadata.
- Each object stores a `sha256` checksum in its metadata and in the `Media` row.
- Public assets are cached `public, max-age=31536000, immutable`; private
  documents are `private, no-store` and forced to download.

## 5. Signed URLs

- Downloads default to **300 s**, uploads to **900 s**.
- Expiry is clamped to **1 s – 7 days**.
- Private documents always go through signed GET URLs with
  `ResponseContentDisposition: attachment`.
- Public assets return a stable URL (`getPublicUrl`) and never a signature.

## 6. Access control

| Permission | Roles | Operations |
| --- | --- | --- |
| `media:write` | super_admin, seo_manager, content_editor | upload, replace, delete |
| `media:read` | super_admin, seo_manager, content_editor, sales_manager, sales_executive, audiologist_reviewer | list, download |

Authorization is enforced server-side (`assertPermission`) in
`src/features/media/media.service.ts`; the UI is never the only guard.

## 7. API

| Route | Methods | Notes |
| --- | --- | --- |
| `/api/upload` | `POST` | multipart `file` + `folder`; rate-limited per user |
| `/api/upload/[key]` | `GET`, `DELETE` | `key` is the `Media` record id (`MED_…`) |

## 8. Smoke test

With `.env.local` configured:

1. Sign in as a `content_editor`/`seo_manager`/`super_admin`.
2. `POST /api/upload` with a small PNG and `folder=products` → expect `201` and
   a `media.url`.
3. Open the URL; it should load from the public bucket host.
4. Upload a PDF to `folder=documents` → `GET /api/upload/<id>` must return a
   `signed: true` URL that expires.
5. `DELETE /api/upload/<id>` → the object is removed and the `Media` row is
   archived (`status=deleted`).
