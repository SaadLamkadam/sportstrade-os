import Papa from "papaparse";
import { z } from "zod";

const BulkSkuRowSchema = z.object({
  sku: z.string().min(3),
  title: z.string().min(2),
  category: z.string().default("Footwear"),
  size: z.string().default("EU 42"),
  color: z.string().default("Navy"),
  warehouseBin: z.string().default("HF-A01-09"),
  locationId: z.enum(["LOC-HAL-FAR", "LOC-SLIEMA-RET", "LOC-OUTLET-QA"]).default("LOC-HAL-FAR"),
  onHand: z.coerce.number().int().positive(),
  msrpExVatEur: z.string().default("129.00"),
  unitLandedCostEur: z.string().default("55.00"),
});

export type BulkSkuRow = z.infer<typeof BulkSkuRowSchema>;

export function parseBulkSkuCsv(csvText: string): {
  validRows: BulkSkuRow[];
  errors: Array<{ row: number; message: string }>;
} {
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const validRows: BulkSkuRow[] = [];
  const errors: Array<{ row: number; message: string }> = [];

  for (let i = 0; i < parsed.data.length; i++) {
    const res = BulkSkuRowSchema.safeParse(parsed.data[i]);
    if (res.success) {
      validRows.push(res.data);
    } else {
      errors.push({
        row: i + 2,
        message: res.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; "),
      });
    }
  }

  return { validRows, errors };
}
