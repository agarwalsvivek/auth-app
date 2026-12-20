/**
 * Validates a `?redirect=` value so it can only point inside this app. Anything else
 * would be an open redirect. It compares origins after parsing, because `//evil.com`,
 * `/\evil.com` and even `/<tab>/evil.com` look like paths but lead to another site.
 */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  const { origin } = window.location;
  if (!URL.canParse(value, origin) || new URL(value, origin).origin !== origin) return undefined;
  // Not the parsed path: that of "/.//evil.com" is "//evil.com".
  return value;
}
