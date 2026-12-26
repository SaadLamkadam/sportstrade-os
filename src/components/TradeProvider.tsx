"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Role = "admin" | "buyer" | "retailer" | "warehouse";
export type ThemeMode = "auto" | "light" | "dark";

export interface Snapshot {
  timestampUtc: string;
  entityName: string;
  eori: string;
  hub: string;
  kpis: {
    totalOnHand: number;
    totalAvailable: number;
    activeContainers: number;
    openCreditHolds: number;
    pendingQuoteApprovals: number;
    misSlottedSkus: number;
    auditChainValid: boolean;
    auditChainLength: number;
    auditHeadHash: string;
  };
  inventory: Array<{
    sku: string;
    title: string;
    category: string;
    hsCode: string;
    size: string;
    color: string;
    warehouseBin: string;
    abcZone: string;
    ean13?: string;
    unitLandedCostEur: string;
    msrpExVatEur: string;
    onHand: number;
    reserved: number;
    allocated: number;
    available: number;
  }>;
  suppliers: Array<{
    code: string;
    name: string;
    country: string;
    otifPct: number;
    leadTimeMeanDays: number;
    defectRatePct: number;
    compositeScore: number;
    tier: string;
    recommendation: string;
  }>;
  containers: Array<{
    containerNo: string;
    vessel: string;
    originPort: string;
    routeFlag: string;
    etaUtc: string;
    customsCleared: boolean;
    risk: { riskScore: number; band: string; recommendedBufferDays: number };
    documents: Array<{ code: string; label: string; verified: boolean; reference: string }>;
  }>;
  retailers: Array<{
    accountCode: string;
    name: string;
    country: string;
    arCurrentEur: string;
    ar1to30Eur: string;
    ar31to60Eur: string;
    ar61to90Eur: string;
    ar90PlusEur: string;
    pendingAllocationsEur: string;
    exposure: {
      totalExposureEur: string;
      creditLimitEur: string;
      utilizationPct: number;
      overdue60dPlusEur: string;
      onHold: boolean;
      holdReason: string | null;
    };
  }>;
  quotes: Array<{
    id: string;
    accountCode: string;
    sku: string;
    quantity: number;
    pocketPriceEur: string;
    pocketMarginPct: number;
    status: string;
    approvalReason: string | null;
    createdAtUtc: string;
  }>;
  slotting: Array<{
    sku: string;
    size: string;
    color: string;
    currentBin: string;
    currentZone: string;
    recommendedZone: string;
    monthlyPicks: number;
    coi: number;
    misSlotted: boolean;
  }>;
  wavePreview: {
    waveId: string;
    totalLines: number;
    totalUnits: number;
    estimatedTravelMetersBaseline: number;
    estimatedTravelMetersSerpentine: number;
    travelReductionPct: number;
    orderedPicks: Array<{
      orderId: string;
      sku: string;
      size: string;
      color: string;
      qty: number;
      warehouseBin: string;
      zone: string;
      aisle: number;
      bay: number;
    }>;
  };
  flags: Array<{ key: string; description: string; enabled: boolean; rolloutPct: number; updatedAtUtc: string }>;
  shops: Array<{
    slug: string;
    name: string;
    channel: "B2C_WEB" | "CLUB_MICROSHOP" | "OUTLET_POS" | "B2B_PORTAL";
    discountPct: number;
    vatRatePct: number;
    active: boolean;
    outletRefurbUnits: number;
    grossRevenueEur: number;
    realizedMarginEur: number;
    ordersCount: number;
    accentHex: string;
    tagline: string;
  }>;
  orders: Array<{
    id: string;
    shopSlug: string;
    shopName: string;
    channel: "B2C_WEB" | "CLUB_MICROSHOP" | "OUTLET_POS" | "B2B_PORTAL";
    customerName: string;
    customerCode?: string;
    taxCode?: string;
    shippingAddress?: string;
    paymentStatus?: "UNPAID" | "PAID";
    pickedLineKeys?: string[];
    packedBoxCount?: number | null;
    packedWeightKg?: number | null;
    carrier?: string | null;
    trackingNo?: string | null;
    sscc18?: string | null;
    packedAtUtc?: string | null;
    shippedAtUtc?: string | null;
    paidAtUtc?: string | null;
    status:
      | "QUOTED"
      | "HOLD_REVIEW"
      | "CONFIRMED"
      | "PICKING"
      | "PACKED"
      | "SHIPPED"
      | "INVOICED"
      | "PAID"
      | "RMA_RETURNED"
      | "CANCELLED";
    lines: Array<{ sku: string; size: string; color: string; quantity: number; unitPriceEur: string; unitCostEur: string }>;
    totalUnits: number;
    subtotalExVatEur: string;
    vatEur: string;
    totalIncVatEur: string;
    realizedMarginEur: string;
    pocketMarginPct: number;
    firedRules: string[];
    invoiceNo: string | null;
    createdAtUtc: string;
  }>;
  purchaseOrders?: Array<{
    id: string;
    supplierCode: string;
    containerNo: string | null;
    dockDoor: string;
    status: "ISSUED" | "IN_TRANSIT" | "RECEIVED";
    lines: Array<{ sku: string; size: string; color: string; quantity: number; unitFobEur: string }>;
    totalFobEur: string;
    createdAtUtc: string;
  }>;
  rmas?: Array<{
    id: string;
    orderId: string;
    sku: string;
    size: string;
    color: string;
    quantity: number;
    reason: string;
    status: "REQUESTED" | "RECEIVED" | "GRADED_CLOSED";
    grade?: "GRADE_A_RESTOCK" | "GRADE_B_REFURBISH" | "GRADE_C_DEFECT_CLAIM";
    creditNoteNo?: string | null;
    createdAtUtc: string;
  }>;
  customers?: Array<{
    accountCode: string;
    name: string;
    segment: "B2B" | "CLUB" | "B2C";
    country: string;
    vatId: string;
    taxCode: "MT_VAT_18" | "EU_REVERSE_0";
    paymentTerms: "IMMEDIATE" | "NET_30" | "NET_60";
  }>;
  undoAvailable?: boolean;
  undoLastLabel?: string | null;
  auditRecent: Array<{
    seq: number;
    timestampUtc: string;
    actorRole: string;
    action: string;
    entityId: string;
    prevHash?: string;
    entryHash: string;
  }>;
  traceSpans: Array<{
    traceId: string;
    spanId: string;
    operation: string;
    status: string;
    durationMs: number;
    timestampUtc: string;
  }>;
  metrics: {
    requestsTotal: number;
    idempotencyReplays: number;
    idempotencyConflicts: number;
    customsHolds: number;
    marginOverrides: number;
    fraudBlocks: number;
  };
}

export interface SessionInfo {
  sub: string;
  email: string;
  displayName: string;
  organization: string;
  role: Role;
  authMode: "demo_persona" | "registered_account";
}

interface TradeContextValue {
  snap: Snapshot | null;
  role: Role;
  sessionInfo: SessionInfo | null;
  setRole: (role: Role) => void;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
  theme: ThemeMode;
  cycleTheme: () => void;
  loading: boolean;
  statusMsg: string;
  receipt: string;
  callApi: (
    label: string,
    url: string,
    opts?: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: Record<string, unknown>; idempotencyKey?: string },
  ) => Promise<Record<string, unknown> & { ok: boolean; httpStatus: number }>;
  undoLastAction: () => Promise<void>;
  refresh: (activeRole?: Role) => Promise<void>;
}

const TradeContext = createContext<TradeContextValue | null>(null);

export function TradeProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [role, setRoleState] = useState<Role>("retailer");
  const [sessionInfo, setSessionInfo] = useState<SessionInfo | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("auto");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Ready: Click any action to inspect live JSON or RFC 7807 response.");
  const [receipt, setReceipt] = useState("Click any action button to run against the live API and inspect the JSON receipt.");

  const refresh = async (activeRole?: Role) => {
    const r = activeRole ?? role;
    const res = await fetch("/api/v1/state", {
      cache: "no-store",
      headers: { "x-trade-role": r },
    });
    if (res.ok) {
      setSnap(await res.json());
    }
  };

  const refreshSession = async () => {
    const res = await fetch("/api/v1/auth/session", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { authenticated?: boolean; session?: SessionInfo | null };
      setSessionInfo(data.session ?? null);
      if (data.session?.authMode === "registered_account") {
        setRoleState(data.session.role);
        await refresh(data.session.role);
      }
    }
  };

  const signOut = async () => {
    await fetch("/api/v1/auth/session", { method: "DELETE" });
    setSessionInfo(null);
    setRoleState("retailer");
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("sportstrade-role", "retailer");
    }
    await refresh("retailer");
  };

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.sessionStorage.getItem("sportstrade-role") : null;
    const initialRole: Role =
      saved === "admin" || saved === "buyer" || saved === "retailer" || saved === "warehouse" ? saved : "retailer";
    setRoleState(initialRole);
    void refresh(initialRole);
    void refreshSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (theme === "auto") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }, [theme]);

  const setRole = (next: Role) => {
    if (sessionInfo?.authMode === "registered_account") {
      return;
    }
    void fetch("/api/v1/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "switch_demo_role", role: next }),
    }).then(async (res) => {
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        setReceipt(JSON.stringify(errBody, null, 2));
        setStatusMsg(`Role switch failed -> HTTP ${res.status}`);
        return;
      }
      setRoleState(next);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("sportstrade-role", next);
      }
      await refresh(next);
    });
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };

  const callApi: TradeContextValue["callApi"] = async (label, url, opts) => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {
        "x-trade-role": role,
      };
      if (opts?.method && opts.method !== "GET") {
        headers["content-type"] = "application/json";
        headers["idempotency-key"] = opts.idempotencyKey ?? `ui-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      }
      const res = await fetch(url, {
        method: opts?.method ?? "GET",
        headers,
        body: opts?.body ? JSON.stringify(opts.body) : undefined,
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (json.snapshot) {
        setSnap(json.snapshot as Snapshot);
      }
      const { snapshot: _omitted, ...display } = json;
      void _omitted;
      setReceipt(JSON.stringify(display, null, 2));
      setStatusMsg(`${label} -> HTTP ${res.status} (role: ${role})`);
      return {
        ...display,
        ok: res.ok && display.ok !== false,
        httpStatus: res.status,
      };
    } finally {
      setLoading(false);
    }
  };

  const undoLastAction = async () => {
    const res = await callApi("Undo last change", "/api/v1/state/restore", { method: "POST" });
    if (res.ok) {
      setStatusMsg(`Undid: ${String(res.restoredLabel ?? "last action")}`);
    }
  };

  return (
    <TradeContext.Provider
      value={{
        snap,
        role,
        sessionInfo,
        setRole,
        refreshSession,
        signOut,
        theme,
        cycleTheme,
        loading,
        statusMsg,
        receipt,
        callApi,
        undoLastAction,
        refresh,
      }}
    >
      {children}
    </TradeContext.Provider>
  );
}

export function useTrade() {
  const ctx = useContext(TradeContext);
  if (!ctx) throw new Error("useTrade must be used inside TradeProvider");
  return ctx;
}
