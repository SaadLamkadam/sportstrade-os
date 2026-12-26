import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const MAX_SINGLE_CHUNK_KB = 450;
const MAX_TOTAL_JS_KB = 3500;

function walkJs(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

const chunksDir = join(process.cwd(), ".next", "static", "chunks");
if (!existsSync(chunksDir)) {
  console.log("Perf budget check skipped: .next/static/chunks not found (run npm run build first).");
  process.exit(0);
}

const files = walkJs(chunksDir);
let totalBytes = 0;
let largestBytes = 0;
let largestName = "";

for (const f of files) {
  const size = statSync(f).size;
  totalBytes += size;
  if (size > largestBytes) {
    largestBytes = size;
    largestName = f.split("/chunks/").pop() ?? f;
  }
}

const totalKb = Math.round(totalBytes / 1024);
const largestKb = Math.round(largestBytes / 1024);
const ok = largestKb <= MAX_SINGLE_CHUNK_KB && totalKb <= MAX_TOTAL_JS_KB;

console.log(
  `Perf Budget Check: ${ok ? "PASS" : "FAIL"} | chunks=${files.length} total=${totalKb}KB (limit ${MAX_TOTAL_JS_KB}KB) largest=${largestKb}KB (${largestName}, limit ${MAX_SINGLE_CHUNK_KB}KB)`,
);
if (!ok) process.exit(1);
