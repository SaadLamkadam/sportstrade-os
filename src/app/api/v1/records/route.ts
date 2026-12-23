import { NextRequest, NextResponse } from "next/server";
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

function checkRole(req: NextRequest, entity: EntityType) {
  const role = req.headers.get("x-trade-role") || "admin";
  if (role === "retailer" && entity !== "quotes") {
    return {
      role,
      denied: NextResponse.json(
        {
          code: "ST-1013",
          detail: "Role cannot modify warehouse or import records",
          role,
        },
        { status: 403 },
      ),
    };
  }
  return { role, denied: null };
}

async function handleUpsert(req: NextRequest, action: "POST" | "PATCH") {
  const body = (await req.json()) as { entity?: EntityType; data?: Record<string, unknown> };
  const entity = body.entity;
  const data = body.data ?? {};
  if (!entity || !["inventory", "containers", "quotes", "picks"].includes(entity)) {
    return NextResponse.json({ code: "ST-4001", detail: "Invalid entity" }, { status: 400 });
  }

  const { role, denied } = checkRole(req, entity);
  if (denied) return denied;

  const s = getTradeState();
  s.metrics.requestsTotal += 1;

  if (entity === "inventory") {
    upsertInventoryVariant(role, {
      sku: String(data.sku ?? "NEW-SKU-01"),
      title: String(data.title ?? "New Sports Product"),
      category: String(data.category ?? "Footwear"),
      hsCode: data.hsCode ? String(data.hsCode) : undefined,
      size: String(data.size ?? "EU 42"),
      color: String(data.color ?? "Navy"),
      warehouseBin: String(data.warehouseBin ?? "HF-A01-09"),
      abcZone: (data.abcZone === "B" || data.abcZone === "C" ? data.abcZone : "A"),
      unitLandedCostEur: data.unitLandedCostEur ? String(data.unitLandedCostEur) : undefined,
      msrpExVatEur: String(data.msrpExVatEur ?? "119.00"),
      onHand: typeof data.onHand === "number" ? data.onHand : Number(data.onHand ?? 0),
      onHandDelta: typeof data.onHandDelta === "number" ? data.onHandDelta : Number(data.onHandDelta ?? 0),
    });
  } else if (entity === "containers") {
    upsertContainer(role, {
      containerNo: String(data.containerNo ?? `MSCU${Date.now().toString().slice(-6)} [SYNTH]`),
      vessel: String(data.vessel ?? "Med Feeder Atlas"),
      originPort: String(data.originPort ?? "PTLEI (Leixoes)"),
      routeFlag: data.routeFlag === "RED_SEA_CAPE_REROUTE" ? "RED_SEA_CAPE_REROUTE" : "MED_FEEDER_DIRECT",
      etaUtc: data.etaUtc ? String(data.etaUtc) : undefined,
      dwellHours: typeof data.dwellHours === "number" ? data.dwellHours : Number(data.dwellHours ?? 18),
      verifyAllDocs: Boolean(data.verifyAllDocs),
    });
  } else if (entity === "quotes") {
    updateQuote(role, {
      id: String(data.id ?? ""),
      quantity: data.quantity !== undefined ? Number(data.quantity) : undefined,
      pocketPriceEur: data.pocketPriceEur ? String(data.pocketPriceEur) : undefined,
      pocketMarginPct: data.pocketMarginPct !== undefined ? Number(data.pocketMarginPct) : undefined,
      status: data.status as "AUTO_APPROVED" | "PENDING_APPROVAL" | "APPROVED_BY_ADMIN" | undefined,
    });
  } else if (entity === "picks") {
    upsertPickTask(role, {
      orderId: String(data.orderId ?? `ORD-B2B-${Date.now().toString().slice(-3)}`),
      sku: String(data.sku ?? "RUN-CARB-01"),
      size: String(data.size ?? "EU 42"),
      color: String(data.color ?? "Harbor Teal"),
      qty: Math.max(1, Number(data.qty ?? 1)),
      warehouseBin: String(data.warehouseBin ?? "HF-A01-02"),
      zone: (data.zone === "B" || data.zone === "C" ? data.zone : "A"),
      aisle: Math.max(1, Number(data.aisle ?? 1)),
      bay: Math.max(1, Number(data.bay ?? 1)),
    });
  }

  return NextResponse.json({
    ok: true,
    entity,
    action,
    snapshot: buildPublicSnapshot(),
  });
}

export async function POST(req: NextRequest) {
  return handleUpsert(req, "POST");
}

export async function PATCH(req: NextRequest) {
  return handleUpsert(req, "PATCH");
}

export async function DELETE(req: NextRequest) {
  const body = (await req.json()) as { entity?: EntityType; data?: Record<string, unknown> };
  const entity = body.entity;
  const data = body.data ?? {};
  if (!entity || !["inventory", "containers", "quotes", "picks"].includes(entity)) {
    return NextResponse.json({ code: "ST-4001", detail: "Invalid entity" }, { status: 400 });
  }

  const { role, denied } = checkRole(req, entity);
  if (denied) return denied;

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

  return NextResponse.json({
    ok: true,
    entity,
    action: "DELETE",
    snapshot: buildPublicSnapshot(),
  });
}
