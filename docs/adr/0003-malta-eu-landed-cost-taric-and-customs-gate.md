# ADR-0003: Malta-EU Landed Cost, TARIC Duty, and Customs Gate

- **Status:** Accepted
- **Context:** Importing sports goods into Malta Freeport (`MTMAR`) involves HS third-country duties, EUR.1 FTA preferences, and 18% import VAT.
- **Decision:** Gate container clearance on complete verification of mandatory documents (`CI`, `PL`, `BL`, `TARIC`, `EUR1`, `SAD`).
- **Consequences:** Incomplete shipments fail deterministically with `422 ST-2001`.
