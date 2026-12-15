import { GetObjectCommand } from "@aws-sdk/client-s3";

import { getSiteMediaAsset } from "@/config/site-media";
import { getS3 } from "@/lib/tigris/client";

/**
 * Serves whitelisted public site assets stored in Tigris S3 (`public/site/*`).
 * Keeps bucket credentials server-only while working reliably even when the
 * Tigris bucket itself does not allow anonymous public reads.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ name: string }> },
) {
  const { name } = await context.params;
  const asset = getSiteMediaAsset(name);
  if (!asset) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const { client, config } = getS3();
    const object = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: asset.key,
      }),
    );

    if (!object.Body) {
      return new Response("Not found", { status: 404 });
    }

    const bytes = await object.Body.transformToByteArray();
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "content-type": object.ContentType || asset.contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}
