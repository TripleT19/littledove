/**
 * Slug utilities.
 *
 * Every place we build a URL like `/restaurants/${slug}` must run the
 * slug through this first. If it fails, we skip rendering the card
 * entirely rather than emitting a dead link.
 */

const INVALID = new Set(['', 'null', 'undefined', 'none', 'n/a']);

export function isValidSlug(slug: unknown): slug is string {
  if (typeof slug !== 'string') return false;
  const t = slug.trim().toLowerCase();
  if (INVALID.has(t)) return false;
  // Only allow lowercase letters, digits, and hyphens
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t);
}

export function safeSlug(slug: unknown): string | null {
  return isValidSlug(slug) ? String(slug).trim() : null;
}

/**
 * Build a detail-page URL from an API item that may have a broken slug.
 * Returns null if the slug isn't usable so the caller can skip the link.
 */
export function detailUrl(
  segment: string,
  slug: unknown,
): string | null {
  const s = safeSlug(slug);
  if (!s) return null;
  return `/${segment.replace(/^\/|\/$/g, '')}/${s}`;
}

/**
 * Return the first item in `list` that has a valid slug.
 * Useful for the /book page where we need *some* hostel to preselect.
 */
export function firstWithValidSlug<T extends { slug?: unknown }>(
  list: T[],
): T | null {
  return list.find((x) => isValidSlug(x.slug)) ?? null;
}