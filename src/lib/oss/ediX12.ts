import { X12Generator, X12Parser } from "node-x12";

export interface EdiLine {
  sku: string;
  quantity: number;
  unitPriceEur: string;
}

export function generateEdi850FromPo(poId: string, supplierCode: string, lines: EdiLine[]): string {
  const segments = [
    { tag: "BEG", elements: ["00", "SA", poId, "", "20261224"] },
    { tag: "N1", elements: ["SU", supplierCode] },
    ...lines.map((l, idx) => ({
      tag: "PO1",
      elements: [String(idx + 1), String(l.quantity), "EA", l.unitPriceEur, "PE", "VP", l.sku],
    })),
    { tag: "CTT", elements: [String(lines.length)] },
  ];

  const gen = new X12Generator({
    header: ["00", "          ", "00", "          ", "ZZ", "SPORTSTRADEMT  ", "ZZ", supplierCode.padEnd(15, " ").slice(0, 15), "261224", "0800", "U", "00401", "000000850", "0", "T", ">"],
    functionalGroups: [
      {
        header: ["PO", "SPORTSTRADEMT", supplierCode, "20261224", "0800", "1", "X", "004010"],
        transactions: [
          {
            header: ["850", "0001"],
            segments,
          },
        ],
      },
    ],
  });
  return gen.toString();
}

export function generateEdi856FromContainer(containerNo: string, originPort: string, sscc18: string): string {
  const gen = new X12Generator({
    header: ["00", "          ", "00", "          ", "ZZ", "SPORTSTRADEMT  ", "ZZ", "MTMARPORT      ", "261224", "0800", "U", "00401", "000000856", "0", "T", ">"],
    functionalGroups: [
      {
        header: ["SH", "SPORTSTRADEMT", "MTMARPORT", "20261224", "0800", "1", "X", "004010"],
        transactions: [
          {
            header: ["856", "0001"],
            segments: [
              { tag: "BSN", elements: ["00", containerNo.replace(/\s+/g, "").slice(0, 16), "20261224", "0800"] },
              { tag: "REF", elements: ["BM", originPort] },
              { tag: "MAN", elements: ["GM", sscc18] },
            ],
          },
        ],
      },
    ],
  });
  return gen.toString();
}

export function generateEdi810FromOrder(orderId: string, invoiceNo: string, totalEur: string): string {
  const gen = new X12Generator({
    header: ["00", "          ", "00", "          ", "ZZ", "SPORTSTRADEMT  ", "ZZ", "B2BCUSTOMER    ", "261224", "0800", "U", "00401", "000000810", "0", "T", ">"],
    functionalGroups: [
      {
        header: ["IN", "SPORTSTRADEMT", "B2BCUSTOMER", "20261224", "0800", "1", "X", "004010"],
        transactions: [
          {
            header: ["810", "0001"],
            segments: [
              { tag: "BIG", elements: ["20261224", invoiceNo, "20261224", orderId] },
              { tag: "TDS", elements: [String(Math.round(Number(totalEur) * 100))] },
            ],
          },
        ],
      },
    ],
  });
  return gen.toString();
}

export function parseEdiInterchange(rawEdi: string): { transactionCode: string; segmentCount: number } {
  const parser = new X12Parser(false);
  const interchange = parser.parse(rawEdi);
  const tx = interchange.functionalGroups[0]?.transactions[0];
  const segments = tx?.segments ?? [];
  const headerTag = rawEdi.match(/ST\*(\d{3})\*/)?.[1] ?? "UNKNOWN";
  return { transactionCode: headerTag, segmentCount: segments.length };
}
