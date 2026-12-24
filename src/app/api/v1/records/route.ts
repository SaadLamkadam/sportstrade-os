import { handleTradeRoute } from "@/lib/api/http";
import { assertRolePermission } from "@/lib/auth/rbac";
import { resolveRequestRole } from "@/lib/auth/session";
import { assertPositiveDecimalString, assertPositiveIntQuantity, TradeProblemError } from "@/lib/domain/errors";
import {
  buildPublicSnapshot,
  deleteContainer,
  deleteInventoryVariant,
  deletePickTask,
  deleteQuote,
  getTradeState,
  updateQuote,
  upsertContainer,
  upsertInventoryVariant,
  upsertPickTask,
} from "@/lib/store/tradeStore";

type EntityType = "inventory" | "containers" | "quotes" | "picks";

function isValidEntity(val: unknown): val is EntityType {
  return val === "inventory" || val === "containers" || val === "quotes" || val === "picks";
}

function requireEntityPermission(role: ReturnType<typeof resolveRequestRole>["role"], entity: EntityType, data: Record<string, unknown>) {
  if (entity === "inventory") {
    assertRolePermission(role, "inventory:write");
  } else if (entity === "containers") {
    assertRolePermission(role, "containers:clear");
  } else if (entity === "picks") {
    assertRolePermission(role, "wms:pick-pack");
  } else if (entity === "quotes") {
    assertRolePermission(role, "b2b:quote");
    if (data.status === "APPROVED_BY_ADMIN") {
      assertRolePermission(role, "b2b:approve-override");
    }
  }
}

async function handleUpsert(req: Request, action: "POST" | "PATCH") {
  return handleTradeRoute(req, `records.${action.toLowerCase()}`, async () => {
    const body = (await req.json()) as { entity?: unknown; data?: Record<string, unknown> };
    const entity = body.entity;
    const data = body.data ?? {};
    if (!isValidEntity(entity)) {
      throw new TradeProblemError("ST-4002", 400, "VALIDATION_FAILED", "Invalid entity type.");
    }

    const { role } = resolveRequestRole(req, "retailer");
    requireEntityPermission(role, entity, data);

    const s = getTradeState();
    s.metrics.requestsTotal += 1;

    if (entity === "inventory") {
      const parsedOnHand =
        action === "POST"
          ? (typeof data.onHand === "number" ? data.onHand : Number(data.onHand))
          : undefined;
      const parsedDelta =
        data.onHandDelta !== undefined && data.onHandDelta !== ""
          ? (typeof data.onHandDelta === "number" ? data.onHandDelta : Number(data.onHandDelta))
          : undefined;

      upsertInventoryVariant(
        role,
        {
          sku: String(data.sku ?? ""),
          title: String(data.title ?? ""),
          category: String(data.category ?? "Footwear"),
          hsCode: data.hsCode ? String(data.hsCode) : undefined,
          size: String(data.size ?? ""),
          color: String(data.color ?? ""),
          warehouseBin: String(data.warehouseBin ?? "HF-A01-09"),
          abcZone: data.abcZone === "B" || data.abcZone === "C" ? data.abcZone : "A",
          unitLandedCostEur: data.unitLandedCostEur ? String(data.unitLandedCostEur) : undefined,
          msrpExVatEur: String(data.msrpExVatEur ?? "119.00"),
          onHand: parsedOnHand,
          onHandDelta: parsedDelta,
        },
        action === "POST" ? "create" : "edit",
      );
    } else if (entity === "containers") {
      const dwell = data.dwellHours !== undefined ? Number(data.dwellHours) : 18;
      if (!Number.isInteger(dwell) || dwell < 0 || dwell > 720) {
        throw new TradeProblemError(
          "ST-4002",
          422,
          "VALIDATION_FAILED",
          `Field "dwellHours" must be a whole integer between 0 and 720 (received ${String(data.dwellHours)}).`,
        );
      }
      upsertContainer(role, {
        containerNo: String(data.containerNo ?? "").trim(),
        vessel: String(data.vessel ?? "Med Feeder Atlas"),
        originPort: String(data.originPort ?? "PTLEI (Leixoes)"),
        routeFlag: data.routeFlag === "RED_SEA_CAPE_REROUTE" ? "RED_SEA_CAPE_REROUTE" : "MED_FEEDER_DIRECT",
        etaUtc: data.etaUtc ? String(data.etaUtc) : undefined,
        dwellHours: dwell,
        verifyAllDocs: Boolean(data.verifyAllDocs),
      });
    } else if (entity === "quotes") {
      if (data.quantity !== undefined) {
        assertPositiveIntQuantity(Number(data.quantity), "quantity", 10000);
      }
      if (data.pocketPriceEur !== undefined) {
        assertPositiveDecimalString(data.pocketPriceEur, "pocketPriceEur");
      }
      updateQuote(role, {
        id: String(data.id ?? ""),
        quantity: data.quantity !== undefined ? Number(data.quantity) : undefined,
        pocketPriceEur: data.pocketPriceEur ? String(data.pocketPriceEur) : undefined,
        pocketMarginPct: data.pocketMarginPct !== undefined ? Number(data.pocketMarginPct) : undefined,
        status: data.status as "AUTO_APPROVED" | "PENDING_APPROVAL" | "APPROVED_BY_ADMIN" | undefined,
      });
    } else if (entity === "picks") {
      const qty = assertPositiveIntQuantity(Number(data.qty), "qty", 10000);
      upsertPickTask(role, {
        orderId: String(data.orderId ?? `ORD-B2B-${Date.now().toString().slice(-3)}`),
        sku: String(data.sku ?? "RUN-CARB-01"),
        size: String(data.size ?? "EU 42"),
        color: String(data.color ?? "Harbor Teal"),
        qty,
        warehouseBin: String(data.warehouseBin ?? "HF-A01-02"),
        zone: data.zone === "B" || data.zone === "C" ? data.zone : "A",
        aisle: Math.max(1, Number(data.aisle ?? 1)),
        bay: Math.max(1, Number(data.bay ?? 1)),
      });
    }

    return {
      ok: true,
      entity,
      action,
      snapshot: buildPublicSnapshot(role),
    };
  });
}

export async function POST(req: Request) {
  return handleUpsert(req, "POST");
}

export async function PATCH(req: Request) {
  return handleUpsert(req, "PATCH");
}

export async function DELETE(req: Request) {
  return handleTradeRoute(req, "records.delete", async () => {
    const body = (await req.json()) as { entity?: unknown; data?: Record<string, unknown> };
    const entity = body.entity;
    const data = body.data ?? {};
    if (!isValidEntity(entity)) {
      throw new TradeProblemError("ST-4002", 400, "VALIDATION_FAILED", "Invalid entity type.");
    }

    const { role } = resolveRequestRole(req, "retailer");
    requireEntityPermission(role, entity, data);

    const s = getTradeState();
    s.metrics.requestsTotal += 1;

    if (entity === "inventory") {
      deleteInventoryVariant(role, {
        sku: String(data.sku ?? ""),
        size: String(data.size ?? ""),
        color: String(data.color ?? ""),
      });
    } else if (entity === "containers") {
      deleteContainer(role, String(data.containerNo ?? ""));
    } else if (entity === "quotes") {
      deleteQuote(role, String(data.id ?? ""));
    } else if (entity === "picks") {
      deletePickTask(role, String(data.orderId ?? ""), String(data.sku ?? ""));
    }

    return {
      ok: true,
      entity,
      action: "DELETE",
      snapshot: buildPublicSnapshot(role),
    };
  });
}
