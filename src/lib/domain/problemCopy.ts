/**
 * Plain-English Problem Copy Map for every ST-xxxx code in ERROR_CATALOG (Milestone 4).
 * Tested in tests/unit/milestone4-usability.test.ts to guarantee 100% coverage.
 */

export interface ProblemCopyEntry {
  title: string;
  plainMessage: string;
  nextAction: string;
  actionHref?: string;
}

export const PROBLEM_COPY: Record<string, ProblemCopyEntry> = {
  "ST-1001": {
    title: "Invalid quantity",
    plainMessage: "Quantities must be positive whole numbers.",
    nextAction: "Enter a whole integer greater than zero and submit again.",
  },
  "ST-1002": {
    title: "Not enough available stock",
    plainMessage: "The requested quantity exceeds what is currently available to promise.",
    nextAction: "Reduce the quantity or receive more stock in Hal Far inventory.",
    actionHref: "/inventory",
  },
  "ST-1003": {
    title: "Invalid money amount",
    plainMessage: "The currency value is not formatted as a valid decimal amount.",
    nextAction: "Enter a number with up to 4 decimal places (for example 49.90).",
  },
  "ST-1004": {
    title: "Currency mismatch",
    plainMessage: "Cannot combine amounts in two different currencies without FX conversion.",
    nextAction: "Convert both values to EUR using the daily reference FX rate first.",
    actionHref: "/imports",
  },
  "ST-1006": {
    title: "Missing idempotency key",
    plainMessage: "This write request requires an Idempotency-Key header to prevent duplicates.",
    nextAction: "Retry the request with a unique Idempotency-Key header.",
  },
  "ST-1007": {
    title: "Duplicate key with different data",
    plainMessage: "This Idempotency-Key was already used with a different request body.",
    nextAction: "Generate a new Idempotency-Key for a changed request.",
  },
  "ST-1008": {
    title: "Timestamp must be UTC",
    plainMessage: "All timestamps must use ISO-8601 UTC format ending in Z or +00:00.",
    nextAction: "Format the timestamp with toISOString() in UTC.",
  },
  "ST-1009": {
    title: "Ledger is append-only",
    plainMessage: "Existing inventory ledger and audit entries cannot be edited or deleted.",
    nextAction: "Post a new compensating adjustment event instead.",
    actionHref: "/inventory",
  },
  "ST-1013": {
    title: "Permission denied for active role",
    plainMessage: "Your current role does not have permission to perform this action.",
    nextAction: "Switch to an authorized persona on the Account page or request admin access.",
    actionHref: "/account",
  },
  "ST-2001": {
    title: "Customs checklist incomplete",
    plainMessage: "One or more required EU or Malta import documents are missing.",
    nextAction: "Upload or verify the missing documents on the Imports page before clearing.",
    actionHref: "/imports",
  },
  "ST-2002": {
    title: "Credit limit or hold triggered",
    plainMessage: "This B2B order exceeds the retailer credit limit or has overdue AR.",
    nextAction: "Record a SEPA payment or request an audited admin override.",
    actionHref: "/b2b",
  },
  "ST-2003": {
    title: "Margin below floor",
    plainMessage: "The discounted unit price drops pocket margin below the allowed floor.",
    nextAction: "Raise the unit price or request an admin margin override.",
    actionHref: "/b2b",
  },
  "ST-3001": {
    title: "Order held by risk shield",
    plainMessage: "Deterministic fraud or size-sweep checks paused this checkout for review.",
    nextAction: "Review the order details in Governance before releasing stock.",
    actionHref: "/governance",
  },
  "ST-3004": {
    title: "Shipping label required",
    plainMessage: "An order cannot be marked SHIPPED without a carrier tracking label and SSCC-18.",
    nextAction: "Pack the order or generate its 4x6 carrier label first.",
    actionHref: "/wms",
  },
  "ST-3005": {
    title: "Serial number verification required",
    plainMessage: "Serialized carbon gear requires valid IN_STOCK unit serials at packing and matching shipped serials on return.",
    nextAction: "Scan or enter valid unit serial numbers from the serial registry.",
    actionHref: "/orders",
  },
  "ST-3006": {
    title: "Hygiene or food restock blocked",
    plainMessage: "Unsealed skin-contact apparel and ingestible nutrition cannot return to GRADE_A_RESTOCK sellable stock.",
    nextAction: "Grade unsealed hygiene items to GRADE_B_REFURBISH or nutrition to defect claim/write-off.",
    actionHref: "/wms",
  },
  "ST-3007": {
    title: "Insufficient FEFO shelf-life stock",
    plainMessage: "Available non-expired lots do not meet minimum remaining shelf life (30 days B2B, 7 days B2C).",
    nextAction: "Receive a fresher batch lot or fulfill through a shorter-horizon channel.",
    actionHref: "/inventory",
  },
  "ST-3008": {
    title: "Hazmat storage or carrier violation",
    plainMessage: "Pressurized CO2 / dangerous goods require segregated HF-HZ-* bins and surface ADR/IMDG carriers.",
    nextAction: "Select EU_ROAD_FREIGHT or MT_LOCAL_COURIER and keep stock in an HF-HZ-* bin.",
    actionHref: "/wms",
  },
  "ST-3009": {
    title: "Customization gate active",
    plainMessage: "Bespoke customized club kits require completed heat-press QC before packing and block buyer-remorse RMAs.",
    nextAction: "Complete customization QC on the order page or file only verified defect claims.",
    actionHref: "/orders",
  },
  "ST-3010": {
    title: "B2B footwear prepack violation",
    plainMessage: "Size-curve wholesale footwear orders must match the carton case-pack multiple of 6 pairs.",
    nextAction: "Adjust quantity to a multiple of 6 or request an approved broken-pack override.",
    actionHref: "/b2b",
  },
  "ST-3011": {
    title: "Promotion code ineligible",
    plainMessage: "The discount code is unknown, expired, over its usage limit, or does not match the cart rules.",
    nextAction: "Remove the ineligible code or review active rules on the Finance & Promos page.",
    actionHref: "/finance",
  },
  "ST-3012": {
    title: "Gift card unavailable or short balance",
    plainMessage: "The gift card or store-credit voucher is inactive, expired, or lacks sufficient remaining EUR balance.",
    nextAction: "Lower the redemption amount or check the gift card ledger on Finance & Promos.",
    actionHref: "/finance",
  },
  "ST-3013": {
    title: "Unbalanced accounting journal",
    plainMessage: "Every double-entry journal must have at least two lines with total debits equal to total credits.",
    nextAction: "Adjust the debit and credit amounts until they match to the exact cent.",
    actionHref: "/finance",
  },
  "ST-3014": {
    title: "3-way AP match variance hold",
    plainMessage: "Supplier invoice quantity exceeds received GRN goods or unit cost exceeds the 2% tolerance.",
    nextAction: "Verify the Blind GRN receipt or approve with an audited admin override on Finance & Promos.",
    actionHref: "/finance",
  },
  "ST-4002": {
    title: "Validation failed",
    plainMessage: "One or more fields did not pass server-side validation rules.",
    nextAction: "Review the highlighted fields and resubmit.",
  },
  "ST-4004": {
    title: "Record not found",
    plainMessage: "The requested order, variant, or record identifier does not exist.",
    nextAction: "Verify the identifier and return to the list view to pick an active record.",
  },
  "ST-4008": {
    title: "Duplicate record",
    plainMessage: "A record with this SKU, size, color, or container identifier already exists.",
    nextAction: "Edit the existing record or choose a unique identifier.",
  },
  "ST-4009": {
    title: "Invalid state transition",
    plainMessage: "This workflow step cannot be skipped from the record's current status.",
    nextAction: "Complete the preceding required step (for example Pick or Pack) before retrying.",
  },
  "ST-4012": {
    title: "Record changed elsewhere",
    plainMessage: "Another request updated this record before your save completed.",
    nextAction: "Refresh the page to load the latest version and retry.",
  },
  "ST-4013": {
    title: "Payload too large",
    plainMessage: "The request body exceeded the 64 KB server safety limit.",
    nextAction: "Split large imports into smaller batches and retry.",
  },
  "ST-4029": {
    title: "Rate limit reached",
    plainMessage: "Too many write requests were sent in a short window.",
    nextAction: "Wait a few seconds and retry the action.",
  },
  "ST-5000": {
    title: "Unexpected server error",
    plainMessage: "The server encountered an unexpected error while processing this request.",
    nextAction: "Retry once and check the Support page if the error persists.",
    actionHref: "/support",
  },
  "ST-5002": {
    title: "Session secret not configured",
    plainMessage: "SPORTSTRADE_SESSION_SECRET is missing in this production environment.",
    nextAction: "Set SPORTSTRADE_SESSION_SECRET in your deployment environment variables.",
    actionHref: "/integrations",
  },
  "ST-5003": {
    title: "Billing not configured",
    plainMessage: "Stripe API keys or webhook secret are missing; payment was not processed.",
    nextAction: "Use SEPA bank transfer in sandbox mode or configure Stripe keys.",
    actionHref: "/integrations",
  },
};

export function getProblemCopy(code: string): ProblemCopyEntry {
  return (
    PROBLEM_COPY[code] ?? {
      title: "Unexpected error",
      plainMessage: `Error code ${code} occurred.`,
      nextAction: "Check the Support & SLA page for troubleshooting details.",
      actionHref: "/support",
    }
  );
}
