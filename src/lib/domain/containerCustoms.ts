import { TradeProblemError } from "./errors";

export interface CustomsDocItem {
  code: string;
  label: string;
  required: boolean;
  verified: boolean;
  reference: string;
}

export interface ContainerShipment {
  containerNo: string;
  vessel: string;
  originPort: string;
  destinationPort: "MTMAR";
  routeFlag: "RED_SEA_CAPE_REROUTE" | "MED_FEEDER_DIRECT" | "STANDARD_SUEZ";
  etaUtc: string;
  dwellHours: number;
  weatherStrikeAlert: boolean;
  openB2BReservationsImpacted: number;
  customsCleared: boolean;
  documents: CustomsDocItem[];
}

export function computeContainerEtaRisk(c: ContainerShipment, applyCapeBuffer: boolean): {
  riskScore: number;
  band: "LOW" | "MEDIUM" | "HIGH";
  recommendedBufferDays: number;
} {
  let score = 10;
  let bufferDays = 2;
  if (c.routeFlag === "RED_SEA_CAPE_REROUTE") {
    score += applyCapeBuffer ? 42 : 52;
    bufferDays += applyCapeBuffer ? 14 : 18;
  } else if (c.routeFlag === "STANDARD_SUEZ") {
    score += 18;
    bufferDays += 5;
  }
  if (c.dwellHours > 72) {
    score += 18;
    bufferDays += 3;
  } else if (c.dwellHours > 48) {
    score += 10;
    bufferDays += 2;
  }
  if (c.weatherStrikeAlert) {
    score += 15;
    bufferDays += 3;
  }
  if (c.openB2BReservationsImpacted > 100) {
    score += 10;
  }
  const missingReq = c.documents.filter((d) => d.required && !d.verified).length;
  score += missingReq * 6;
  const clamped = Math.min(100, Math.max(0, score));
  const band = clamped >= 70 ? "HIGH" : clamped >= 40 ? "MEDIUM" : "LOW";
  return { riskScore: clamped, band, recommendedBufferDays: bufferDays };
}

export function verifyCustomsClearanceGate(container: ContainerShipment): void {
  const missing = container.documents.filter((d) => d.required && !d.verified);
  if (missing.length > 0) {
    throw new TradeProblemError(
      "ST-2001",
      422,
      "CUSTOMS_CHECKLIST_INCOMPLETE",
      `Container ${container.containerNo} cannot clear Malta Freeport customs. Missing: ${missing.map((m) => m.code).join(", ")}.`,
    );
  }
}
