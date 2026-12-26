import { NextResponse } from "next/server";
import { TradeProblemError } from "@/lib/domain/errors";
import { startTraceSpan } from "@/lib/domain/auditObservabilityFlags";
import { getTradeState } from "@/lib/store/tradeStore";
import { assertPayloadSize, assertWriteRateLimit } from "./rateLimit";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export async function handleTradeRoute(
  req: Request,
  operation: string,
  fn: (traceId: string) => Promise<Record<string, unknown>> | Record<string, unknown>,
) {
  const state = getTradeState();
  state.metrics.requestsTotal += 1;
  const incomingTrace = req.headers.get("x-trace-id") ?? undefined;
  const correlationId = req.headers.get("x-correlation-id") ?? `corr_${Date.now().toString(36)}`;
  const span = startTraceSpan(operation, { method: req.method }, incomingTrace);

  try {
    if (MUTATING_METHODS.has(req.method.toUpperCase())) {
      assertPayloadSize(req);
      await assertWriteRateLimit(req, operation);
    }

    const body = await fn(span.traceId);
    const recorded = span.finish("OK");
    state.traceSpans.push(recorded);
    if (state.traceSpans.length > 50) state.traceSpans.shift();

    return NextResponse.json(body, {
      status: 200,
      headers: {
        "X-Trace-Id": span.traceId,
        "X-Correlation-Id": correlationId,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const recorded = span.finish("ERROR");
    state.traceSpans.push(recorded);
    if (state.traceSpans.length > 50) state.traceSpans.shift();

    if (err instanceof TradeProblemError) {
      if (err.code === "ST-1007") state.metrics.idempotencyConflicts += 1;
      if (err.code === "ST-2001") state.metrics.customsHolds += 1;
      if (err.code === "ST-3001") state.metrics.fraudBlocks += 1;
      return NextResponse.json(err.toProblemJson(new URL(req.url).pathname), {
        status: err.status,
        headers: {
          "Content-Type": "application/problem+json",
          "X-Trace-Id": span.traceId,
          "X-Correlation-Id": correlationId,
        },
      });
    }

    const message = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json(
      {
        type: "https://sportstrade-os.example/errors/st-5000",
        title: "INTERNAL_ERROR",
        status: 500,
        detail: message,
        code: "ST-5000",
      },
      {
        status: 500,
        headers: {
          "Content-Type": "application/problem+json",
          "X-Trace-Id": span.traceId,
          "X-Correlation-Id": correlationId,
        },
      },
    );
  }
}
