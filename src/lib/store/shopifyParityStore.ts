import {
  postBalancedJournalEntry,
  type JournalEntry,
  type ThreeWayMatchRecord,
} from "@/lib/domain/accountingThreeWayMatch";
import type {
  B2bPriceList,
  PrebookCommitment,
  SeasonalOrderWindow,
} from "@/lib/domain/b2bPriceListsSeasons";
import type {
  BackInStockSubscription,
  ProductBundleKit,
  ProductCollection,
} from "@/lib/domain/collectionsBundles";
import {
  createTenantApiKey,
  type TenantApiKeyRecord,
  type WebhookDeliveryReceipt,
  type WebhookSubscriptionRecord,
} from "@/lib/domain/customerPortalWebhooks";
import type { PosRegisterSession } from "@/lib/domain/posAndCartonization";
import {
  issueGiftCard,
  type GiftCardAccount,
  type PromotionRule,
} from "@/lib/domain/promotionsGiftCards";

export interface CycleCountRecord {
  id: string;
  sku: string;
  size: string;
  color: string;
  previousOnHand: number;
  countedOnHand: number;
  variance: number;
  actorRole: string;
  ledgerEventId: string | null;
  journalId: string | null;
  recordedAtUtc: string;
}

export interface ShopifyParityState {
  promotions: PromotionRule[];
  giftCards: GiftCardAccount[];
  collections: ProductCollection[];
  bundles: ProductBundleKit[];
  waitlist: BackInStockSubscription[];
  priceLists: B2bPriceList[];
  seasonWindows: SeasonalOrderWindow[];
  prebookCommitments: PrebookCommitment[];
  posRegisters: PosRegisterSession[];
  cycleCounts: CycleCountRecord[];
  journals: JournalEntry[];
  threeWayMatches: ThreeWayMatchRecord[];
  apiKeys: TenantApiKeyRecord[];
  webhookSubscriptions: WebhookSubscriptionRecord[];
  webhookDeliveries: WebhookDeliveryReceipt[];
}

function buildSeedParityState(): ShopifyParityState {
  const seedKey = createTenantApiKey("valletta-imports", "Default Demo Read Key", ["orders:read", "inventory:read"]);
  const openingJournal = postBalancedJournalEntry({
    referenceId: "OPENING-2026",
    description: "Opening synthetic finished-goods inventory balance (Hal Far)",
    actorRole: "admin",
    postedAtUtc: "2026-12-23T08:00:00.000Z",
    lines: [
      { accountCode: "1200", debitEur: "82500.00", creditEur: "0.00" },
      { accountCode: "2100", debitEur: "0.00", creditEur: "82500.00" },
    ],
  });
  const seedSaleJournal = postBalancedJournalEntry({
    referenceId: "OMN-2026-404",
    description: "Invoiced outlet sale OMN-2026-404 (INV-MT-2026-1001)",
    actorRole: "admin",
    postedAtUtc: "2026-12-22T16:40:00.000Z",
    lines: [
      { accountCode: "1100", debitEur: "131.87", creditEur: "0.00" },
      { accountCode: "4000", debitEur: "0.00", creditEur: "111.75" },
      { accountCode: "2200", debitEur: "0.00", creditEur: "20.12" },
    ],
  });

  return {
    promotions: [
      {
        id: "PR-MALTA10",
        code: "MALTA10",
        title: "10% off Malta Trade Launch",
        kind: "PERCENTAGE",
        valuePct: 10,
        minSubtotalEur: "50.00",
        stackable: true,
        maxUses: 500,
        usedCount: 12,
        startsAtUtc: "2026-01-01T00:00:00.000Z",
        expiresAtUtc: "2028-12-31T23:59:59.000Z",
        active: true,
      },
      {
        id: "PR-FREESHIP150",
        code: "FREESHIP150",
        title: "Free EU shipping over EUR 150",
        kind: "FREE_SHIPPING",
        minSubtotalEur: "150.00",
        stackable: true,
        maxUses: 1000,
        usedCount: 34,
        startsAtUtc: "2026-01-01T00:00:00.000Z",
        expiresAtUtc: "2028-12-31T23:59:59.000Z",
        active: true,
      },
      {
        id: "PR-OUTLET20",
        code: "OUTLET20",
        title: "EUR 20 fixed discount on Hal Far Outlet",
        kind: "FIXED_AMOUNT",
        fixedAmountEur: "20.00",
        minSubtotalEur: "80.00",
        allowedChannels: ["OUTLET_POS", "B2C_WEB"],
        stackable: false,
        maxUses: 250,
        usedCount: 7,
        startsAtUtc: "2026-01-01T00:00:00.000Z",
        expiresAtUtc: "2028-12-31T23:59:59.000Z",
        active: true,
      },
      {
        id: "PR-BXGY",
        code: "BUY2GET1",
        title: "Buy 2 Get 1 Free (cheapest eligible unit)",
        kind: "BUY_X_GET_Y",
        buyQty: 2,
        getFreeQty: 1,
        minSubtotalEur: "40.00",
        stackable: false,
        maxUses: 100,
        usedCount: 3,
        startsAtUtc: "2026-01-01T00:00:00.000Z",
        expiresAtUtc: "2028-12-31T23:59:59.000Z",
        active: true,
      },
    ],
    giftCards: [
      issueGiftCard({
        code: "GC-MT-2026-1001",
        initialBalanceEur: "250.00",
        issuedToEmail: "members@vallettaathletics.mt",
        source: "PURCHASED",
      }),
      issueGiftCard({
        code: "GC-RMA-CREDIT-50",
        initialBalanceEur: "50.00",
        issuedToEmail: "returns@sliemapro.mt",
        source: "RMA_STORE_CREDIT",
        linkedRmaId: "RMA-2026-771",
      }),
    ],
    collections: [
      {
        slug: "road-running",
        title: "Road & Trail Running",
        seoDescription: "Carbon-plated road racing shoes and trail runners.",
        mode: "SMART_CATEGORY",
        matchCategories: ["Footwear"],
        featured: true,
      },
      {
        slug: "padel-tour",
        title: "Padel Pro & Tour",
        seoDescription: "Carbon padel rackets for Malta and Sicily clubs.",
        mode: "SMART_CATEGORY",
        matchCategories: ["Padel"],
        featured: true,
      },
      {
        slug: "triathlon-open-water",
        title: "Triathlon & Open Water",
        seoDescription: "Neoprene wetsuits and anti-fog goggles.",
        mode: "SMART_CATEGORY",
        matchCategories: ["Triathlon"],
        featured: true,
      },
      {
        slug: "teamwear-nutrition",
        title: "Club Teamwear, Nutrition & Hazmat",
        seoDescription: "Bespoke kits, isotonic gels, and ADR CO2 inflators.",
        mode: "SMART_CATEGORY",
        matchCategories: ["Apparel", "Football", "Nutrition", "Custom Teamwear", "Cycling Hazmat"],
        featured: false,
      },
    ],
    bundles: [
      {
        bundleSku: "BND-PADEL-STARTER",
        title: "Mediterranean Padel Starter Kit",
        bundlePriceExVatEur: "179.00",
        components: [
          { sku: "PAD-CTRL-11", size: "OS", color: "Cobalt", qtyPerBundle: 1 },
          { sku: "APP-COMP-07", size: "M", color: "Navy", qtyPerBundle: 1 },
        ],
      },
      {
        bundleSku: "BND-MARATHON-RACE",
        title: "Valletta Marathon Race Day Bundle",
        bundlePriceExVatEur: "199.00",
        components: [
          { sku: "RUN-CARB-01", size: "EU 42", color: "Harbor Teal", qtyPerBundle: 1 },
          { sku: "NUT-GEL-24", size: "24x60ml", color: "Citrus", qtyPerBundle: 2 },
        ],
      },
    ],
    waitlist: [],
    priceLists: [
      {
        id: "PL-VIP-CLUB",
        name: "VIP Malta Sports Club Tier",
        currency: "EUR",
        assignedAccountCodes: ["CLB-MT-05"],
        tierBreaks: [
          { minQty: 1, discountOffWholesalePct: 0 },
          { minQty: 12, discountOffWholesalePct: 6 },
          { minQty: 36, discountOffWholesalePct: 12 },
        ],
        hardMarginFloorPct: 18,
      },
      {
        id: "PL-EU-DISTRIBUTOR",
        name: "EU Regional Distributor Contract",
        currency: "EUR",
        assignedAccountCodes: ["RET-IT-02", "RET-MT-01"],
        tierBreaks: [
          { minQty: 1, discountOffWholesalePct: 4 },
          { minQty: 24, discountOffWholesalePct: 10 },
          { minQty: 72, discountOffWholesalePct: 16 },
        ],
        hardMarginFloorPct: 18,
      },
    ],
    seasonWindows: [
      {
        seasonCode: "SS27_PREBOOK",
        label: "Spring / Summer 2027 Pre-Book",
        mode: "PREBOOK_FORWARD",
        linkedContainerNo: "MSCU8492014 [SYNTH]",
        depositPct: 30,
        closesAtUtc: "2027-02-28T23:59:59.000Z",
        open: true,
      },
      {
        seasonCode: "FW26_AT_ONCE",
        label: "Fall / Winter 2026 At-Once Stock",
        mode: "AT_ONCE_STOCK",
        linkedContainerNo: null,
        depositPct: 0,
        closesAtUtc: "2027-03-31T23:59:59.000Z",
        open: true,
      },
    ],
    prebookCommitments: [],
    posRegisters: [
      {
        registerId: "POS-SLIEMA-01",
        label: "Sliema Strand Retail Counter",
        locationId: "LOC-SLIEMA-RET",
        shopSlug: "malta-athletics",
        openedAtUtc: "2026-12-26T08:00:00.000Z",
        transactions: [],
      },
      {
        registerId: "POS-HALFAR-OUTLET-01",
        label: "Hal Far Factory Outlet Desk",
        locationId: "LOC-OUTLET-QA",
        shopSlug: "hal-far-outlet",
        openedAtUtc: "2026-12-26T08:00:00.000Z",
        transactions: [],
      },
    ],
    cycleCounts: [],
    journals: [openingJournal, seedSaleJournal],
    threeWayMatches: [],
    apiKeys: [seedKey.record],
    webhookSubscriptions: [
      {
        id: "WH-SEED-01",
        url: "https://erp.valletta-sports.example/webhooks/sportstrade",
        events: ["order.created", "order.shipped", "finance.journal_posted"],
        signingSecretPrefix: "whsec_demo_",
        active: true,
        createdAtUtc: "2026-12-23T08:00:00.000Z",
      },
    ],
    webhookDeliveries: [],
  };
}

const g = globalThis as unknown as {
  __sportstradeParity?: ShopifyParityState;
};

export function getParityState(): ShopifyParityState {
  if (!g.__sportstradeParity) {
    g.__sportstradeParity = buildSeedParityState();
  }
  return g.__sportstradeParity;
}

export function resetParityState(): ShopifyParityState {
  g.__sportstradeParity = buildSeedParityState();
  return g.__sportstradeParity;
}
