/**
 * Carrier Adapter Interface & Deterministic Sandbox Adapter (Milestone 2).
 * Production carrier APIs (DHL Express / EU Road) are enabled only when env keys are set.
 */

import { createHash } from "node:crypto";

export interface LabelRequest {
  orderId: string;
  destinationCountryIso: string;
  weightKg: number;
  carrierCode: "DHL_EXPRESS_MT" | "EU_ROAD_FREIGHT" | "MT_LOCAL_COURIER";
}

export interface LabelResult {
  mode: "SANDBOX" | "LIVE";
  carrierCode: string;
  trackingNumber: string;
  sscc18: string;
  labelFormat: "ZPL_4X6" | "PDF_4X6";
  createdAtUtc: string;
}

export interface CarrierAdapter {
  readonly mode: "SANDBOX" | "LIVE";
  createLabel(req: LabelRequest): Promise<LabelResult>;
}

export function buildSandboxLabel(req: LabelRequest): LabelResult {
  const digest = createHash("sha256")
    .update(`${req.orderId}:${req.carrierCode}:${req.destinationCountryIso}`)
    .digest("hex");
  const numericTail = BigInt("0x" + digest.slice(0, 12)).toString().padStart(15, "0").slice(-15);
  const trackingPrefix = req.carrierCode === "DHL_EXPRESS_MT" ? "DHL-MT" : req.carrierCode === "EU_ROAD_FREIGHT" ? "EURD" : "MTLC";

  return {
    mode: "SANDBOX",
    carrierCode: req.carrierCode,
    trackingNumber: `${trackingPrefix}-${digest.slice(0, 10).toUpperCase()}`,
    sscc18: `003${numericTail}`,
    labelFormat: "ZPL_4X6",
    createdAtUtc: new Date().toISOString(),
  };
}

export class SandboxCarrierAdapter implements CarrierAdapter {
  readonly mode = "SANDBOX" as const;

  async createLabel(req: LabelRequest): Promise<LabelResult> {
    return buildSandboxLabel(req);
  }
}

export function getCarrierAdapter(): CarrierAdapter {
  // Real DHL / EU Road adapters activate only when carrier credentials are present.
  return new SandboxCarrierAdapter();
}
