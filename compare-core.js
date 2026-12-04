export const MAX_COMPARE = 3;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

export function normalizeCompareIds(value) {
  let input = value;
  if (typeof value === "string") {
    try { input = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(input)) return [];
  const ids = [];
  for (const item of input) {
    if (typeof item !== "string" || !ID_PATTERN.test(item) || ids.includes(item)) continue;
    ids.push(item);
    if (ids.length === MAX_COMPARE) break;
  }
  return ids;
}

export function toggleCompareId(current, productId) {
  const ids = normalizeCompareIds(current);
  if (typeof productId !== "string" || !ID_PATTERN.test(productId)) {
    return { ids, changed: false, reason: "invalid" };
  }
  if (ids.includes(productId)) {
    return { ids: ids.filter(id => id !== productId), changed: true, reason: "removed" };
  }
  if (ids.length >= MAX_COMPARE) {
    return { ids, changed: false, reason: "limit" };
  }
  return { ids: [...ids, productId], changed: true, reason: "added" };
}