# ADR-0004: B2B Price Waterfall Margin Guardrail and Credit Exposure

- **Status:** Accepted
- **Context:** Unchecked discounts and aged receivables erode wholesale profitability.
- **Decision:** Evaluate every B2B quote against AR ageing (`60d+` overdue hold) and pocket margin thresholds (`28%` target, `18%` hard floor).
- **Consequences:** Exceptions require audited `admin` override (`403 ST-1013` for unauthorized roles).
