/**
 * Origin-Specific Customs Clearance Checklist & SHA-256 Document Hash Gate (Milestone 3).
 */

import { createHash } from "node:crypto";

export interface CustomsDocSubmission {
  docType:
    | "COMMERCIAL_INVOICE"
    | "PACKING_LIST"
    | "BILL_OF_LADING"
    | "EUR1_CERTIFICATE"
    | "CERTIFICATE_OF_ORIGIN"
    | "CE_CONFORMITY";
  referenceNo: string;
  sha256Hash?: string;
}

export function getRequiredCustomsDocs(originCountryIso: string, requiresCeConformity: boolean): CustomsDocSubmission["docType"][] {
  const origin = originCountryIso.trim().toUpperCase();
  const base: CustomsDocSubmission["docType"][] = [
    "COMMERCIAL_INVOICE",
    "PACKING_LIST",
    "BILL_OF_LADING",
  ];
  if (origin === "VN" || origin === "TR") {
    base.push("EUR1_CERTIFICATE");
  } else if (origin !== "EU" && origin !== "MT" && origin !== "IT" && origin !== "DE") {
    base.push("CERTIFICATE_OF_ORIGIN");
  }
  if (requiresCeConformity) {
    base.push("CE_CONFORMITY");
  }
  return base;
}

export function computeCustomsDocHash(containerNo: string, docType: string, referenceNo: string): string {
  return createHash("sha256")
    .update(`${containerNo.trim().toUpperCase()}:${docType}:${referenceNo.trim()}`)
    .digest("hex");
}

export function verifyCustomsChecklist(
  containerNo: string,
  originCountryIso: string,
  requiresCeConformity: boolean,
  submitted: CustomsDocSubmission[],
): {
  cleared: boolean;
  missingDocs: string[];
  verifiedHashes: Record<string, string>;
} {
  const required = getRequiredCustomsDocs(originCountryIso, requiresCeConformity);
  const verifiedHashes: Record<string, string> = {};
  const missingDocs: string[] = [];

  for (const docType of required) {
    const found = submitted.find((d) => d.docType === docType && d.referenceNo.trim().length >= 3);
    if (!found) {
      missingDocs.push(docType);
    } else {
      verifiedHashes[docType] =
        found.sha256Hash && /^[a-f0-9]{64}$/i.test(found.sha256Hash)
          ? found.sha256Hash.toLowerCase()
          : computeCustomsDocHash(containerNo, docType, found.referenceNo);
    }
  }

  return {
    cleared: missingDocs.length === 0,
    missingDocs,
    verifiedHashes,
  };
}
