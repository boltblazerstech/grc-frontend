/**
 * Formats GST core business activity text cleanly for cards, tables, and exports
 * by restricting displayed text to at most 12 words and 75 characters.
 */
export function formatCoreActivity(raw, { fallback = 'Manufacturer', maxWords = 12, maxChars = 75 } = {}) {
  if (raw === null || raw === undefined) return fallback;
  const normalized = String(raw).replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.toUpperCase() === 'NA' || normalized.toUpperCase() === 'N/A') {
    return fallback;
  }

  let candidate = normalized;
  let truncated = false;

  const words = candidate.split(' ').filter(Boolean);
  if (words.length > maxWords) {
    candidate = words.slice(0, maxWords).join(' ').replace(/[,;:/-]+$/, '').trim();
    truncated = true;
  }

  const budget = maxChars - 3;
  if ((truncated ? `${candidate}...` : candidate).length > maxChars) {
    let sliced = candidate.slice(0, Math.max(1, budget));
    const lastSpace = sliced.lastIndexOf(' ');
    if (lastSpace >= Math.floor(budget * 0.55)) {
      sliced = sliced.slice(0, lastSpace);
    }
    candidate = sliced.replace(/[,;:/-]+$/, '').trim();
    truncated = true;
  }

  return truncated ? `${candidate}...` : candidate;
}
