import { TradeProblemError } from "@/lib/domain/errors";
import type { TradeRole } from "@/lib/domain/inventoryLedger";

export type Permission =
  | "inventory:read"
  | "inventory:write"
  | "landed-cost:calculate"
  | "containers:clear"
  | "b2b:quote"
  | "b2b:approve-override"
  | "replenishment:optimize"
  | "wms:wave"
  | "returns:grade"
  | "b2c:fraud-screen"
  | "flags:toggle"
  | "audit:verify";

const ROLE_PERMISSIONS: Record<TradeRole, Permission[]> = {
  admin: [
    "inventory:read",
    "inventory:write",
    "landed-cost:calculate",
    "containers:clear",
    "b2b:quote",
    "b2b:approve-override",
    "replenishment:optimize",
    "wms:wave",
    "returns:grade",
    "b2c:fraud-screen",
    "flags:toggle",
    "audit:verify",
  ],
  buyer: [
    "inventory:read",
    "landed-cost:calculate",
    "containers:clear",
    "replenishment:optimize",
    "audit:verify",
  ],
  retailer: [
    "inventory:read",
    "inventory:write",
    "b2b:quote",
    "b2c:fraud-screen",
    "audit:verify",
  ],
  warehouse: [
    "inventory:read",
    "inventory:write",
    "wms:wave",
    "returns:grade",
    "audit:verify",
  ],
};

export function parseRoleHeader(headerVal: string | null): TradeRole {
  const lower = (headerVal ?? "admin").trim().toLowerCase();
  if (lower === "admin" || lower === "buyer" || lower === "retailer" || lower === "warehouse") {
    return lower;
  }
  return "admin";
}

export function assertRolePermission(role: TradeRole, permission: Permission): void {
  const allowed = ROLE_PERMISSIONS[role] ?? [];
  if (!allowed.includes(permission)) {
    throw new TradeProblemError(
      "ST-1013",
      403,
      "FORBIDDEN_ROLE",
      `Role "${role}" is not permitted to perform "${permission}". Switch to an authorized role in the header.`,
    );
  }
}
