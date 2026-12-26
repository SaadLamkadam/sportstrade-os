/**
 * Malta-Relevant Sports HS/TARIC Duty Rates & EUR.1 Preferential Origins (Milestone 3).
 * Reference rate table (SYNTHETIC / editable in runtime state).
 */

export interface TaricRateRow {
  hsCode: string;
  chapter: string;
  description: string;
  mfnDutyPct: number;
  eur1PreferentialPct: number;
  preferentialOrigins: string[];
  ceConformityRequired: boolean;
}

export interface FxRateMap {
  EUR: number;
  USD: number;
  GBP: number;
  CNY: number;
  updatedAtUtc: string;
  source: string;
}

export const DEFAULT_TARIC_RATES: TaricRateRow[] = [
  {
    hsCode: "6402.99.98",
    chapter: "64",
    description: "Sports footwear with outer soles and uppers of rubber/plastics",
    mfnDutyPct: 16.9,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "EU"],
    ceConformityRequired: false,
  },
  {
    hsCode: "6404.11.00",
    chapter: "64",
    description: "Tennis, basketball, gym and training shoes (textile upper)",
    mfnDutyPct: 16.9,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "EU"],
    ceConformityRequired: false,
  },
  {
    hsCode: "6109.10.00",
    chapter: "61",
    description: "Performance T-shirts, singlets and vests, knitted",
    mfnDutyPct: 12.0,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "BD", "EU"],
    ceConformityRequired: false,
  },
  {
    hsCode: "6211.33.10",
    chapter: "62",
    description: "Tracksuits and teamwear, man-made fibres",
    mfnDutyPct: 12.0,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "EU"],
    ceConformityRequired: false,
  },
  {
    hsCode: "9506.59.00",
    chapter: "95",
    description: "Padel rackets and tennis/squash rackets",
    mfnDutyPct: 4.7,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "EU"],
    ceConformityRequired: true,
  },
  {
    hsCode: "9506.29.00",
    chapter: "95",
    description: "Marine and watersports equipment",
    mfnDutyPct: 2.7,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "EU"],
    ceConformityRequired: true,
  },
  {
    hsCode: "4202.92.91",
    chapter: "42",
    description: "Sports bags and kit bags",
    mfnDutyPct: 2.7,
    eur1PreferentialPct: 0.0,
    preferentialOrigins: ["VN", "TR", "EU"],
    ceConformityRequired: false,
  },
];

export const DEFAULT_FX_RATES: FxRateMap = {
  EUR: 1.0,
  USD: 0.925,
  GBP: 1.168,
  CNY: 0.128,
  updatedAtUtc: "2026-12-26T00:00:00.000Z",
  source: "ECB_REFERENCE_SYNTHETIC",
};

export function resolveEffectiveDutyPct(
  rates: TaricRateRow[],
  hsCode: string,
  originCountryIso: string,
  hasEur1Certificate: boolean,
): { dutyPct: number; preferentialApplied: boolean; row: TaricRateRow | null } {
  const row = rates.find((r) => r.hsCode === hsCode) ?? null;
  if (!row) {
    return { dutyPct: 12.0, preferentialApplied: false, row: null };
  }
  const origin = originCountryIso.trim().toUpperCase();
  if (hasEur1Certificate && row.preferentialOrigins.includes(origin)) {
    return { dutyPct: row.eur1PreferentialPct, preferentialApplied: true, row };
  }
  return { dutyPct: row.mfnDutyPct, preferentialApplied: false, row };
}
