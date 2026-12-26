import { describe, expect, it } from "vitest";
import { ERROR_CATALOG } from "@/lib/domain/errors";
import { PROBLEM_COPY, getProblemCopy } from "@/lib/domain/problemCopy";

describe("Milestone 4: Usability Problem Copy Coverage", () => {
  it("maps 100% of ERROR_CATALOG codes to plain-English PROBLEM_COPY with nextAction", () => {
    for (const err of ERROR_CATALOG) {
      const copy = PROBLEM_COPY[err.code];
      expect(copy, `Missing PROBLEM_COPY for ${err.code}`).toBeDefined();
      expect(copy.plainMessage.trim().length).toBeGreaterThan(10);
      expect(copy.nextAction.trim().length).toBeGreaterThan(10);
    }
  });

  it("provides a safe fallback for unknown error codes", () => {
    const fb = getProblemCopy("ST-9999");
    expect(fb.title).toBe("Unexpected error");
    expect(fb.actionHref).toBe("/support");
  });
});
