/**
 * Validates a `?redirect=` value so it can only point inside this app.
 * Rejects absolute URLs and protocol-relative ones like `//evil.com` or
 * `/\evil.com`, which would otherwise be an open redirect.
 */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return undefined;
  }
  return value;
}
