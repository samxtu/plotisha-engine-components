/**
 * Input checks for values that end up in links, styles or network requests.
 * Frameworks such as Lit bind attributes as-is (no URL sanitising), so every
 * URL or colour that reaches the DOM is checked here first.
 */

const LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const WEB_PROTOCOLS = new Set(["http:", "https:"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
// Characters browsers strip from URLs before parsing them (tabs, newlines, control characters).
const STRIPPED = /[\u0000-\u0020\u007f-\u009f]/g;

function protocolOf(url: string): string | null {
  const cleaned = url.replace(STRIPPED, "");
  if (!cleaned) return null;
  try {
    // Relative URLs resolve against a placeholder origin and count as https.
    return new URL(cleaned, "https://relative.invalid/").protocol;
  } catch {
    return null;
  }
}

/**
 * True for links that are safe to put in an `href`: http(s), mailto, tel and
 * relative URLs. False for javascript:, data:, vbscript: and anything unparsable.
 */
export function isSafeLinkUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const protocol = protocolOf(url);
  return protocol !== null && LINK_PROTOCOLS.has(protocol);
}

/** True for http(s) or relative URLs: images, tiles and other resources the page loads. */
export function isSafeResourceUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const protocol = protocolOf(url);
  return protocol !== null && WEB_PROTOCOLS.has(protocol);
}

/** True for https URLs, and for http on this machine (localhost, 127.0.0.1, [::1], *.localhost) during development. */
export function isSecureEndpoint(url: unknown): url is string {
  if (typeof url !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }
  if (parsed.protocol === "https:") return true;
  return parsed.protocol === "http:" && (LOCAL_HOSTS.has(parsed.hostname) || parsed.hostname.endsWith(".localhost"));
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const NAMED = /^[a-z]{3,30}$/i;
const FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*[-+0-9a-z.%,/\s]*\)$/i;
const VARIABLE = /^var\(\s*--[a-z0-9_-]+\s*(?:,\s*(?:#[0-9a-f]{3,8}|[a-z]{3,30}))?\s*\)$/i;

/**
 * True when the value is a plain CSS colour (hex, a named colour, rgb()/hsl()
 * and the other colour functions, or var(--name)). Rejects anything that could
 * add other CSS declarations, such as `red; background: url(…)`.
 */
export function isSafeCssColor(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (!v || v.length > 64) return false;
  return HEX.test(v) || NAMED.test(v) || FUNCTION.test(v) || VARIABLE.test(v);
}
