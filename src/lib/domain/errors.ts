export class TradeProblemError extends Error {
  readonly code: string;
  readonly status: number;
  readonly title: string;
  readonly detail: string;

  constructor(code: string, status: number, title: string, detail: string) {
    super(`${code} ${title}: ${detail}`);
    this.name = "TradeProblemError";
    this.code = code;
    this.status = status;
    this.title = title;
    this.detail = detail;
  }

  toProblemJson(instance?: string) {
    return {
      type: `https://sportstrade-os.example/errors/${this.code.toLowerCase()}`,
      title: this.title,
      status: this.status,
      detail: this.detail,
      code: this.code,
      instance: instance ?? "/api/v1",
      timestampUtc: new Date().toISOString(),
    };
  }
}

export function assertUtcTimestamp(ts: string): string {
  const trimmed = ts.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(trimmed)) {
    throw new TradeProblemError(
      "ST-1008",
      400,
      "NON_UTC_TIMESTAMP",
      `Timestamp "${ts}" must be explicit ISO-8601 UTC (trailing Z or +00:00).`,
    );
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    throw new TradeProblemError(
      "ST-1008",
      400,
      "NON_UTC_TIMESTAMP",
      `Timestamp "${ts}" is not a valid calendar date.`,
    );
  }
  return new Date(parsed).toISOString();
}

export function nowUtc(): string {
  return new Date().toISOString();
}

export function assertPositiveIntQuantity(
  val: unknown,
  fieldName = "quantity",
  maxAllowed?: number,
): number {
  if (typeof val !== "number" || !Number.isFinite(val) || !Number.isInteger(val) || val <= 0) {
    throw new TradeProblemError(
      "ST-1001",
      422,
      "INVALID_QUANTITY",
      `Field "${fieldName}" must be a positive whole integer (received ${String(val)}).`,
    );
  }
  if (maxAllowed !== undefined && val > maxAllowed) {
    throw new TradeProblemError(
      "ST-1002",
      422,
      "INSUFFICIENT_AVAILABLE_STOCK",
      `Requested ${val} for "${fieldName}" exceeds available stock (${maxAllowed}).`,
    );
  }
  return val;
}

export function assertNonZeroIntDelta(
  val: unknown,
  fieldName = "onHandDelta",
  maxAbs = 100000,
): number {
  if (typeof val !== "number" || !Number.isFinite(val) || !Number.isInteger(val) || val === 0 || Math.abs(val) > maxAbs) {
    throw new TradeProblemError(
      "ST-1001",
      422,
      "INVALID_QUANTITY",
      `Field "${fieldName}" must be a non-zero whole integer between -${maxAbs} and ${maxAbs} (received ${String(val)}).`,
    );
  }
  return val;
}

export function assertPositiveDecimalString(
  val: unknown,
  fieldName: string,
): string {
  const raw = typeof val === "string" ? val.trim() : String(val ?? "").trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(raw)) {
    throw new TradeProblemError(
      "ST-1003",
      400,
      "INVALID_MONETARY_AMOUNT",
      `Field "${fieldName}" must be a positive decimal amount (received "${raw}").`,
    );
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    throw new TradeProblemError(
      "ST-1003",
      400,
      "INVALID_MONETARY_AMOUNT",
      `Field "${fieldName}" must be greater than zero (received "${raw}").`,
    );
  }
  return num.toFixed(2);
}

export const ERROR_CATALOG = [
  { code: "ST-1001", status: 422, name: "INVALID_QUANTITY", meaning: "Ledger delta or order quantity violates integer bounds." },
  { code: "ST-1002", status: 422, name: "INSUFFICIENT_AVAILABLE_STOCK", meaning: "Reservation or allocation exceeds available SKU-size-color stock." },
  { code: "ST-1003", status: 400, name: "INVALID_MONETARY_AMOUNT", meaning: "Decimal money string is malformed or violates scale rules." },
  { code: "ST-1004", status: 422, name: "CURRENCY_MISMATCH", meaning: "Monetary operation attempted across mismatched ISO-4217 currencies." },
  { code: "ST-1006", status: 400, name: "MISSING_IDEMPOTENCY_KEY", meaning: "Mutating endpoint requires Idempotency-Key header." },
  { code: "ST-1007", status: 409, name: "IDEMPOTENCY_PAYLOAD_MISMATCH", meaning: "Same Idempotency-Key reused with a different SHA-256 payload digest." },
  { code: "ST-1008", status: 400, name: "NON_UTC_TIMESTAMP", meaning: "Timestamp must be explicit ISO-8601 UTC (Z or +00:00)." },
  { code: "ST-1009", status: 409, name: "IMMUTABLE_LEDGER_VIOLATION", meaning: "Attempted update or delete on append-only ledger or audit rows." },
  { code: "ST-1013", status: 403, name: "FORBIDDEN_ROLE", meaning: "Active RBAC role lacks permission for the requested operation." },
  { code: "ST-2001", status: 422, name: "CUSTOMS_CHECKLIST_INCOMPLETE", meaning: "Container clearance blocked until all required EU/Malta documents are verified." },
  { code: "ST-2002", status: 422, name: "CREDIT_LIMIT_EXCEEDED", meaning: "B2B quote breaches retailer credit limit or 60d+ overdue hold." },
  { code: "ST-2003", status: 422, name: "MARGIN_FLOOR_BREACH", meaning: "B2B pocket margin fell below hard floor without admin override." },
  { code: "ST-3001", status: 422, name: "FRAUD_BLOCK_HOLD", meaning: "B2C checkout held by deterministic chargeback/size-sweep risk shield." },
  { code: "ST-3004", status: 422, name: "CARRIER_LABEL_REQUIRED", meaning: "Carrier label and SSCC-18 are required before marking an order SHIPPED." },
  { code: "ST-3005", status: 422, name: "SERIAL_NUMBER_REQUIRED", meaning: "Serialized carbon/composite article requires valid registered unit serial numbers at pack/ship and matching shipped serial verification on RMA." },
  { code: "ST-3006", status: 422, name: "HYGIENE_OR_FOOD_RESTOCK_FORBIDDEN", meaning: "Unsealed skin-contact hygiene apparel or ingestible nutrition cannot be graded into GRADE_A_RESTOCK (and nutrition cannot be refurbished)." },
  { code: "ST-3007", status: 422, name: "LOT_EXPIRED_OR_SHORT_DATED", meaning: "FEFO lot allocation blocked because remaining non-expired shelf life falls below channel minimum (30 days B2B / 7 days B2C)." },
  { code: "ST-3008", status: 422, name: "HAZMAT_STORAGE_OR_CARRIER_FORBIDDEN", meaning: "Pressurized/lithium dangerous goods require segregated HF-HZ-* bin storage and ADR/IMDG surface carriers (air freight forbidden)." },
  { code: "ST-3009", status: 422, name: "CUSTOMIZATION_OR_BESPOKE_GATE", meaning: "Bespoke customized club kit requires completed embellishment QC before packing and blocks non-defect buyer-remorse RMAs." },
  { code: "ST-3010", status: 422, name: "PREPACK_ASSORTMENT_VIOLATION", meaning: "Size-curve footwear B2B wholesale prepack order must match carton case-pack multiple unless broken-pack override is approved." },
  { code: "ST-3011", status: 422, name: "PROMOTION_INVALID_OR_INELIGIBLE", meaning: "Promotion code does not exist, is expired, exceeds usage limit, fails channel/subtotal eligibility, or violates stackability." },
  { code: "ST-3012", status: 422, name: "GIFT_CARD_INSUFFICIENT_OR_INACTIVE", meaning: "Gift card or store-credit voucher is missing, inactive, expired, or has insufficient EUR balance." },
  { code: "ST-3013", status: 422, name: "UNBALANCED_JOURNAL_ENTRY", meaning: "Double-entry accounting journal rejected because total debits do not equal total credits." },
  { code: "ST-3014", status: 422, name: "THREE_WAY_MATCH_VARIANCE_HOLD", meaning: "Supplier invoice failed 3-way AP match against Purchase Order and Blind GRN receipt beyond tolerance." },
  { code: "ST-4002", status: 422, name: "VALIDATION_FAILED", meaning: "Request payload failed schema or numeric bounds validation." },
  { code: "ST-4004", status: 404, name: "NOT_FOUND", meaning: "Requested record or order identifier does not exist." },
  { code: "ST-4008", status: 409, name: "DUPLICATE_ENTITY", meaning: "Duplicate SKU-size-color variant or container key already exists." },
  { code: "ST-4009", status: 409, name: "INVALID_TRANSITION", meaning: "Requested workflow state transition is not permitted from current state." },
  { code: "ST-4012", status: 409, name: "OPTIMISTIC_LOCK_CONFLICT", meaning: "Record was modified by another request (stale stateVersion). Refresh and retry." },
  { code: "ST-4013", status: 413, name: "PAYLOAD_TOO_LARGE", meaning: "Request body exceeds maximum permitted size." },
  { code: "ST-4029", status: 429, name: "RATE_LIMITED", meaning: "Too many mutating requests from this client. Wait and retry." },
  { code: "ST-5000", status: 500, name: "INTERNAL_ERROR", meaning: "Unexpected server error occurred while processing the request." },
  { code: "ST-5002", status: 503, name: "AUTH_SECRET_NOT_CONFIGURED", meaning: "SPORTSTRADE_SESSION_SECRET is missing in production environment." },
  { code: "ST-5003", status: 503, name: "BILLING_NOT_CONFIGURED", meaning: "Stripe keys or webhook secret are not configured; payment cannot be processed." },
] as const;
