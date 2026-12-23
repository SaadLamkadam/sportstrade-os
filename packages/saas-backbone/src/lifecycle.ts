import type { EnvLike } from "./core";

export interface OutboxMessage {
  appId: string;
  dedupeKey: string;
  channel: "email" | "push";
  recipient: string;
  subject?: string;
  html?: string;
  text: string;
}

export interface OutboxDriver {
  readonly mode: "live" | "local-fallback";
  send(message: OutboxMessage): Promise<{ ok: boolean; providerId?: string }>;
}

export class DryRunOutboxDriver implements OutboxDriver {
  readonly mode = "local-fallback" as const;
  public sent: OutboxMessage[] = [];
  async send(message: OutboxMessage): Promise<{ ok: boolean; providerId?: string }> {
    this.sent.push(message);
    return { ok: true, providerId: `dry_${message.dedupeKey}` };
  }
}

export class ResendEmailDriver implements OutboxDriver {
  readonly mode = "live" as const;
  constructor(
    private readonly apiKey: string,
    private readonly fromEmail = "onboarding@resend.dev",
  ) {}

  async send(message: OutboxMessage): Promise<{ ok: boolean; providerId?: string }> {
    if (message.channel !== "email") return { ok: false };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: this.fromEmail,
        to: [message.recipient],
        subject: message.subject ?? "Update",
        html: message.html,
        text: message.text,
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { id?: string };
    return { ok: true, providerId: data.id };
  }
}

export class LifecycleOutbox {
  private dedupe = new Set<string>();
  constructor(private readonly driver: OutboxDriver = new DryRunOutboxDriver()) {}

  async enqueue(message: OutboxMessage): Promise<{ queued: boolean; deduplicated: boolean; providerId?: string }> {
    const key = `${message.appId}:${message.dedupeKey}`;
    if (this.dedupe.has(key)) return { queued: false, deduplicated: true };
    const res = await this.driver.send(message);
    if (res.ok) this.dedupe.add(key);
    return { queued: res.ok, deduplicated: false, providerId: res.providerId };
  }
}

export function createLifecycleOutbox(env: EnvLike = process.env): LifecycleOutbox {
  if (env.RESEND_API_KEY) return new LifecycleOutbox(new ResendEmailDriver(env.RESEND_API_KEY, env.RESEND_FROM_EMAIL));
  return new LifecycleOutbox(new DryRunOutboxDriver());
}
