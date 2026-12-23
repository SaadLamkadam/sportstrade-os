import type { EnvLike, QuotaDecision } from "./core";

export interface RateLimitStore {
  increment(key: string, windowMs: number, nowMs: number): Promise<{ count: number; resetAt: number }>;
  getBudgetUsed(key: string): Promise<number>;
  addBudgetUsed(key: string, amountUsd: number): Promise<number>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  private budgets = new Map<string, number>();

  async increment(key: string, windowMs: number, nowMs: number): Promise<{ count: number; resetAt: number }> {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= nowMs) {
      const next = { count: 1, resetAt: nowMs + windowMs };
      this.buckets.set(key, next);
      return next;
    }
    existing.count += 1;
    return existing;
  }

  async getBudgetUsed(key: string): Promise<number> {
    return this.budgets.get(key) ?? 0;
  }

  async addBudgetUsed(key: string, amountUsd: number): Promise<number> {
    const next = (this.budgets.get(key) ?? 0) + amountUsd;
    this.budgets.set(key, next);
    return next;
  }
}

export class UpstashRestRateLimitStore implements RateLimitStore {
  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
  ) {}

  private async cmd(args: (string | number)[]): Promise<unknown> {
    const res = await fetch(this.restUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.restToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash error ${res.status}`);
    const data = (await res.json()) as { result: unknown };
    return data.result;
  }

  async increment(key: string, windowMs: number, nowMs: number): Promise<{ count: number; resetAt: number }> {
    const count = Number(await this.cmd(["INCR", key]));
    if (count === 1) await this.cmd(["PEXPIRE", key, windowMs]);
    return { count, resetAt: nowMs + windowMs };
  }

  async getBudgetUsed(key: string): Promise<number> {
    const val = await this.cmd(["GET", key]);
    return val ? Number(val) : 0;
  }

  async addBudgetUsed(key: string, amountUsd: number): Promise<number> {
    const next = Number(await this.cmd(["INCRBYFLOAT", key, amountUsd]));
    await this.cmd(["EXPIRE", key, 86400]);
    return next;
  }
}

export function createRateLimitStore(env: EnvLike = process.env): RateLimitStore {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return new UpstashRestRateLimitStore(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
  }
  return new MemoryRateLimitStore();
}

export class SlidingWindowShield {
  constructor(private readonly store: RateLimitStore = new MemoryRateLimitStore()) {}

  async consume(params: {
    appId: string;
    subjectKey: string;
    metric: string;
    limit: number;
    windowMs?: number;
    estimatedCostUsd?: number;
    dailyBudgetUsd?: number;
    nowMs?: number;
  }): Promise<QuotaDecision> {
    const nowMs = params.nowMs ?? Date.now();
    const windowMs = params.windowMs ?? 24 * 60 * 60 * 1000;
    const dayBucket = new Date(nowMs).toISOString().slice(0, 10);

    if (params.dailyBudgetUsd && params.estimatedCostUsd) {
      const budgetKey = `saas:${params.appId}:budget:${dayBucket}`;
      const used = await this.store.getBudgetUsed(budgetKey);
      if (used + params.estimatedCostUsd > params.dailyBudgetUsd) {
        return {
          allowed: false,
          metric: params.metric,
          remaining: 0,
          limit: params.limit,
          resetAt: nowMs + windowMs,
          reason: "budget_cap",
          fallback: "heuristic",
        };
      }
      await this.store.addBudgetUsed(budgetKey, params.estimatedCostUsd);
    }

    const bucketKey = `saas:${params.appId}:rl:${params.metric}:${params.subjectKey}:${dayBucket}`;
    const res = await this.store.increment(bucketKey, windowMs, nowMs);
    if (res.count > params.limit) {
      return {
        allowed: false,
        metric: params.metric,
        remaining: 0,
        limit: params.limit,
        resetAt: res.resetAt,
        reason: "rate_limit",
        fallback: "heuristic",
      };
    }

    return {
      allowed: true,
      metric: params.metric,
      remaining: Math.max(0, params.limit - res.count),
      limit: params.limit,
      resetAt: res.resetAt,
      fallback: "heuristic",
    };
  }
}
