export type FieldMergeRule =
  | "max"
  | "min"
  | "union"
  | "latest"
  | { kind: "unionByKey"; key: string; maxItems?: number }
  | { kind: "recordMax" };

/**
 * Deterministic, field-level CRDT-inspired state merger for reconciling
 * offline guest progress with cloud state upon sign-in.
 * 100% pure TypeScript -- runs in Node, Edge, Browser, Capacitor, Expo, and Tauri.
 */
export function mergeAppState<T extends { updatedAt?: number }>(
  local: T,
  remote: T,
  rules: Partial<Record<keyof T, FieldMergeRule>>,
): T {
  const localTs = typeof local.updatedAt === "number" ? local.updatedAt : 0;
  const remoteTs = typeof remote.updatedAt === "number" ? remote.updatedAt : 0;
  const primary = remoteTs > localTs ? remote : local;
  const merged = { ...primary } as Record<string, unknown>;
  const localRec = local as unknown as Record<string, unknown>;
  const remoteRec = remote as unknown as Record<string, unknown>;

  for (const [field, rule] of Object.entries(rules) as [string, FieldMergeRule | undefined][]) {
    if (!rule) continue;
    const lVal = localRec[field];
    const rVal = remoteRec[field];

    if (rule === "max" && typeof lVal === "number" && typeof rVal === "number") {
      merged[field] = Math.max(lVal, rVal);
    } else if (rule === "min" && typeof lVal === "number" && typeof rVal === "number") {
      merged[field] = Math.min(lVal, rVal);
    } else if (rule === "union" && Array.isArray(lVal) && Array.isArray(rVal)) {
      merged[field] = [...new Set([...rVal, ...lVal])];
    } else if (rule === "latest") {
      merged[field] = remoteTs >= localTs ? rVal : lVal;
    } else if (typeof rule === "object" && rule.kind === "recordMax") {
      const out: Record<string, number> = {};
      const lObj = (lVal && typeof lVal === "object" ? lVal : {}) as Record<string, number>;
      const rObj = (rVal && typeof rVal === "object" ? rVal : {}) as Record<string, number>;
      for (const key of new Set([...Object.keys(lObj), ...Object.keys(rObj)])) {
        const a = typeof lObj[key] === "number" ? lObj[key] : 0;
        const b = typeof rObj[key] === "number" ? rObj[key] : 0;
        out[key] = Math.max(a, b);
      }
      merged[field] = out;
    } else if (typeof rule === "object" && rule.kind === "unionByKey" && Array.isArray(lVal) && Array.isArray(rVal)) {
      const byKey = new Map<string, unknown>();
      for (const item of [...lVal, ...rVal]) {
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          const k = String(rec[rule.key] ?? "");
          if (k) byKey.set(k, item);
        }
      }
      const list = [...byKey.values()];
      merged[field] = typeof rule.maxItems === "number" ? list.slice(0, rule.maxItems) : list;
    }
  }

  merged.updatedAt = Math.max(localTs, remoteTs);
  return merged as T;
}
