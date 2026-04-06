/**
 * File storage utilities for Open Sunsama API.
 * Uses Cloudflare R2 bindings (S3-compatible, accessed via env.R2_BUCKET).
 */

/**
 * Upload a file to R2.
 * @param bucket - The R2 bucket binding
 * @param key - The object key (path)
 * @param body - The file content
 * @param contentType - The MIME type
 * @returns The proxy URL for accessing the file
 */
export async function uploadToS3(
  bucket: R2Bucket,
  key: string,
  body: ArrayBuffer | ReadableStream | string,
  contentType: string
): Promise<string> {
  await bucket.put(key, body, {
    httpMetadata: { contentType },
  });

  return `/uploads/${key}`;
}

/**
 * Get an object from R2.
 * @param bucket - The R2 bucket binding
 * @param key - The object key
 * @returns The object body, content type, and content length, or null if not found
 */
export async function getS3Object(
  bucket: R2Bucket,
  key: string
): Promise<{
  body: ReadableStream;
  contentType: string;
  contentLength: number;
} | null> {
  const object = await bucket.get(key);

  if (!object) {
    return null;
  }

  return {
    body: object.body,
    contentType: object.httpMetadata?.contentType || 'application/octet-stream',
    contentLength: object.size,
  };
}

/**
 * Delete an object from R2.
 * @param bucket - The R2 bucket binding
 * @param key - The object key
 */
export async function deleteFromS3(bucket: R2Bucket, key: string): Promise<void> {
  await bucket.delete(key);
}

/**
 * Sanitize a filename for use in object keys.
 */
function sanitizeFilename(filename: string): string {
  return filename
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Generate a unique object key for a file upload.
 * Format: {folder}/{userId}/{timestamp}-{sanitized-filename}
 */
export function generateUniqueKey(
  userId: string,
  folder: string,
  filename: string
): string {
  const timestamp = Date.now();
  const sanitizedFilename = sanitizeFilename(filename);
  return `${folder}/${userId}/${timestamp}-${sanitizedFilename}`;
}

/**
 * Extract object key from a proxy URL.
 * URLs are in format: /uploads/{key}
 */
export function extractS3KeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/uploads/')) {
    return url.replace(/^\/uploads\//, '');
  }
  return null;
}

/**
 * Delete a file from R2 if the URL points to our storage.
 * @param bucket - The R2 bucket binding
 * @param url - The proxy URL to delete
 */
export async function deleteFromS3ByUrl(bucket: R2Bucket, url: string | null | undefined): Promise<void> {
  const key = extractS3KeyFromUrl(url);
  if (key) {
    await deleteFromS3(bucket, key);
  }
}
