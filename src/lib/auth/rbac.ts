import { TradeProblemError } from "@/lib/domain/errors";
import type { TradeRole } from "@/lib/domain/inventoryLedger";

export type Permission =
  | "inventory:read"
  | "inventory:write"
  | "landed-cost:calculate"
  | "containers:clear"
  | "purchasing:manage"
  | "customers:manage"
  | "shops:manage"
  | "shops:checkout"
  | "orders:read"
  | "orders:approve"
  | "orders:fulfill"
  | "orders:invoice"
  | "b2b:quote"
  | "b2b:approve-override"
  | "replenishment:optimize"
  | "wms:wave"
  | "wms:pick-pack"
  | "returns:request"
  | "returns:grade"
  | "b2c:fraud-screen"
  | "flags:toggle"
  | "undo:restore"
  | "audit:verify"
  | "commerce:promotions"
  | "pos:operate"
  | "finance:manage"
  | "integrations:manage";

const ROLE_PERMISSIONS: Record<TradeRole, Permission[]> = {
  admin: [
    "inventory:read",
    "inventory:write",
    "landed-cost:calculate",
    "containers:clear",
    "purchasing:manage",
    "customers:manage",
    "shops:manage",
    "shops:checkout",
    "orders:read",
    "orders:approve",
    "orders:fulfill",
    "orders:invoice",
    "b2b:quote",
    "b2b:approve-override",
    "replenishment:optimize",
    "wms:wave",
    "wms:pick-pack",
    "returns:request",
    "returns:grade",
    "b2c:fraud-screen",
    "flags:toggle",
    "undo:restore",
    "audit:verify",
    "commerce:promotions",
    "pos:operate",
    "finance:manage",
    "integrations:manage",
  ],
  buyer: [
    "inventory:read",
    "landed-cost:calculate",
    "containers:clear",
    "purchasing:manage",
    "replenishment:optimize",
    "orders:read",
    "audit:verify",
    "finance:manage",
  ],
  warehouse: [
    "inventory:read",
    "inventory:write",
    "containers:clear",
    "purchasing:manage",
    "orders:read",
    "orders:fulfill",
    "wms:wave",
    "wms:pick-pack",
    "returns:grade",
    "audit:verify",
    "pos:operate",
  ],
  retailer: [
    "inventory:read",
    "shops:checkout",
    "orders:read",
    "b2b:quote",
    "returns:request",
    "b2c:fraud-screen",
    "audit:verify",
    "pos:operate",
  ],
};

export function parseRoleHeader(headerVal: string | null, fallback: TradeRole = "retailer"): TradeRole {
  const lower = (headerVal ?? "").trim().toLowerCase();
  if (lower === "admin" || lower === "buyer" || lower === "retailer" || lower === "warehouse") {
    return lower;
  }
  return fallback;
}

export function canRole(role: TradeRole, permission: Permission): boolean {
  const allowed = ROLE_PERMISSIONS[role] ?? [];
  return allowed.includes(permission);
}

export function assertRolePermission(role: TradeRole, permission: Permission): void {
  if (!canRole(role, permission)) {
    throw new TradeProblemError(
      "ST-1013",
      403,
      "FORBIDDEN_ROLE",
      `Role "${role}" is not permitted to perform "${permission}". Switch to an authorized role in the header.`,
    );
  }
}
