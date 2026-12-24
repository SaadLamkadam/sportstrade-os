import Fuse from "fuse.js";

export type SearchEntityType = "sku" | "order" | "customer" | "po" | "container" | "shop" | "rma";

export interface SearchIndexEntry {
  id: string;
  entity: SearchEntityType;
  code: string;
  title: string;
  subtitle: string;
  href: string;
}

export function searchEnterpriseIndex(
  items: SearchIndexEntry[],
  query: string,
  limit = 15,
): SearchIndexEntry[] {
  const q = query.trim();
  if (!q) return items.slice(0, limit);
  const fuse = new Fuse(items, {
    keys: [
      { name: "code", weight: 0.45 },
      { name: "title", weight: 0.35 },
      { name: "subtitle", weight: 0.2 },
    ],
    threshold: 0.38,
    ignoreLocation: true,
  });
  return fuse.search(q, { limit }).map((r) => r.item);
}
