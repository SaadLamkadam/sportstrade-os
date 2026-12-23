# ADR-0001: Event-Sourced Inventory Ledger and Size-Color Reservations

- **Status:** Accepted
- **Context:** Footwear and apparel require exact availability tracking per `(sku, size, color, warehouseBin)`.
- **Decision:** Model stock changes as append-only ledger events projecting `available = onHand - reserved - allocated >= 0`.
- **Consequences:** Full auditability, deterministic replay, and atomic oversell prevention (`422 ST-1002`).
