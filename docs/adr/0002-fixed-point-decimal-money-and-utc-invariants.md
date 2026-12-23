# ADR-0002: Fixed-Point Decimal Money and UTC Invariants

- **Status:** Accepted
- **Context:** Binary floating-point math causes penny drift across landed cost splits, VAT, and price waterfalls.
- **Decision:** Use `BigInt` fixed-point math scaled at `10_000n` (`DECIMAL(19,4)`) with largest-remainder allocation and explicit ISO-8601 UTC validation (`ST-1008`).
- **Consequences:** Exact conservation invariant `sum(allocated).units === total.units`.
