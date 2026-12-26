import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const INITDB = "/opt/homebrew/bin/initdb";
const PG_CTL = "/opt/homebrew/bin/pg_ctl";
const PSQL = "/opt/homebrew/bin/psql";

const hasNativePostgres = existsSync(INITDB) && existsSync(PG_CTL) && existsSync(PSQL);

describe.skipIf(!hasNativePostgres)("PostgreSQL Milestone 1 Migration & Append-Only Triggers", () => {
  it("applies 003_milestone1_persistence.sql and rejects UPDATE/DELETE on append-only tables", () => {
    const dir = mkdtempSync(join(tmpdir(), "sportstrade-pg-"));
    const port = "55439";
    let started = false;
    try {
      execFileSync(INITDB, ["-D", dir, "-U", "postgres", "--auth=trust", "--encoding=UTF8"], {
        stdio: "ignore",
      });
      execFileSync(
        PG_CTL,
        ["-D", dir, "-o", `-p ${port} -k ${dir} -h 127.0.0.1`, "-l", join(dir, "pg.log"), "start"],
        { stdio: "ignore" },
      );
      started = true;

      const migrationSql = readFileSync(
        join(process.cwd(), "supabase/migrations/003_milestone1_persistence.sql"),
        "utf8",
      );
      execFileSync(PSQL, ["-h", "127.0.0.1", "-p", port, "-U", "postgres", "-v", "ON_ERROR_STOP=1"], {
        input: migrationSql,
        stdio: ["pipe", "ignore", "pipe"],
      });

      // Insert a row into InventoryLedgerEvent
      execFileSync(
        PSQL,
        [
          "-h", "127.0.0.1", "-p", port, "-U", "postgres", "-v", "ON_ERROR_STOP=1",
          "-c",
          `INSERT INTO "InventoryLedgerEvent" ("id","idempotencyKey","payloadHash","eventType","quantityDelta","referenceId","actorRole","occurredAtUtc","variantId")
           VALUES ('evt_1','idem_1','hash_1','CONTAINER_RECEIVED',10,'PO-1','ADMIN',NOW(),'var_1');`,
        ],
        { stdio: "ignore" },
      );

      // UPDATE must fail with ST-1009
      let updateFailed = false;
      try {
        execFileSync(
          PSQL,
          [
            "-h", "127.0.0.1", "-p", port, "-U", "postgres", "-v", "ON_ERROR_STOP=1",
            "-c", `UPDATE "InventoryLedgerEvent" SET "quantityDelta" = 99 WHERE "id" = 'evt_1';`,
          ],
          { stdio: "pipe" },
        );
      } catch (err) {
        const stderr = err instanceof Error && "stderr" in err ? String((err as { stderr?: Buffer }).stderr ?? "") : "";
        updateFailed = stderr.includes("ST-1009");
      }
      expect(updateFailed).toBe(true);

      // DELETE must fail with ST-1009
      let deleteFailed = false;
      try {
        execFileSync(
          PSQL,
          [
            "-h", "127.0.0.1", "-p", port, "-U", "postgres", "-v", "ON_ERROR_STOP=1",
            "-c", `DELETE FROM "InventoryLedgerEvent" WHERE "id" = 'evt_1';`,
          ],
          { stdio: "pipe" },
        );
      } catch (err) {
        const stderr = err instanceof Error && "stderr" in err ? String((err as { stderr?: Buffer }).stderr ?? "") : "";
        deleteFailed = stderr.includes("ST-1009");
      }
      expect(deleteFailed).toBe(true);
    } finally {
      if (started) {
        try {
          execFileSync(PG_CTL, ["-D", dir, "stop", "-m", "immediate"], { stdio: "ignore" });
        } catch {
          // ignore cleanup errors
        }
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
