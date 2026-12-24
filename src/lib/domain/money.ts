export type CurrencyCode = "EUR" | "USD" | "GBP" | "CNY";

const SCALE = 10_000n;
const DECIMALS = 4;

/**
 * Exact fixed-point decimal money value backed by BigInt at 4-decimal scale (DECIMAL(19,4)).
 * Prevents binary floating-point rounding drift in landed cost, duty, VAT, and price waterfalls.
 */
export class Money {
  readonly units: bigint;
  readonly currency: CurrencyCode;

  private constructor(units: bigint, currency: CurrencyCode) {
    this.units = units;
    this.currency = currency;
  }

  static fromUnits(units: bigint, currency: CurrencyCode = "EUR"): Money {
    return new Money(units, currency);
  }

  static zero(currency: CurrencyCode = "EUR"): Money {
    return new Money(0n, currency);
  }

  static parse(value: string | number, currency: CurrencyCode = "EUR"): Money {
    const raw = typeof value === "number" ? value.toFixed(DECIMALS) : value.trim();
    const match = raw.match(/^(-)?(\d+)(?:\.(\d+))?$/);
    if (!match) {
      throw new Error(`ST-1003 INVALID_MONETARY_AMOUNT: cannot parse "${raw}"`);
    }
    const sign = match[1] ? -1n : 1n;
    const whole = BigInt(match[2]);
    const fracRaw = match[3] ?? "";
    const fracPadded = fracRaw.slice(0, DECIMALS).padEnd(DECIMALS, "0");
    let units = whole * SCALE + BigInt(fracPadded);
    // Half-up rounding if extra digits exist beyond 4 decimal places.
    if (fracRaw.length > DECIMALS && Number(fracRaw[DECIMALS]) >= 5) {
      units += 1n;
    }
    return new Money(sign * units, currency);
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new Error(`ST-1004 CURRENCY_MISMATCH: expected ${this.currency}, got ${other.currency}`);
    }
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.units + other.units, this.currency);
  }

  sub(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.units - other.units, this.currency);
  }

  mulInt(qty: number): Money {
    if (!Number.isInteger(qty)) {
      throw new Error(`ST-1003 INVALID_MONETARY_AMOUNT: multiplier must be integer, got ${qty}`);
    }
    return new Money(this.units * BigInt(qty), this.currency);
  }

  /** Multiply by a decimal rate string (e.g. "0.1690" for 16.90% HS duty) using half-up rounding. */
  mulRate(rateDecimal: string | number): Money {
    const rateScaled = Money.parse(rateDecimal, this.currency).units;
    const numerator = this.units * rateScaled;
    const absNum = numerator < 0n ? -numerator : numerator;
    const sign = numerator < 0n ? -1n : 1n;
    const quotient = absNum / SCALE;
    const remainder = absNum % SCALE;
    const rounded = remainder * 2n >= SCALE ? quotient + 1n : quotient;
    return new Money(sign * rounded, this.currency);
  }

  divInt(divisor: number): Money {
    if (!Number.isInteger(divisor) || divisor === 0) {
      throw new Error(`ST-1003 INVALID_MONETARY_AMOUNT: invalid divisor ${divisor}`);
    }
    const d = BigInt(divisor);
    const absNum = this.units < 0n ? -this.units : this.units;
    const sign = this.units < 0n ? -1n : 1n;
    const quotient = absNum / d;
    const remainder = absNum % d;
    const rounded = remainder * 2n >= d ? quotient + 1n : quotient;
    return new Money(sign * rounded, this.currency);
  }

  convertTo(target: CurrencyCode, fxRate: string | number): Money {
    if (this.currency === target) return this;
    const converted = this.mulRate(fxRate);
    return new Money(converted.units, target);
  }

  /**
   * Largest-remainder exact allocation across weighted buckets.
   * Invariant: sum(result).units === this.units (zero penny drift).
   */
  allocateByWeights(weights: number[]): Money[] {
    if (weights.length === 0) return [];
    const totalWeight = weights.reduce((s, w) => s + Math.max(0, w), 0);
    if (totalWeight <= 0) {
      throw new Error("ST-1003 INVALID_MONETARY_AMOUNT: allocation weights must sum > 0");
    }
    const weightScale = 1_000_000n;
    const scaledWeights = weights.map((w) => BigInt(Math.round(Math.max(0, w) * 1_000_000)));
    const totalScaled = scaledWeights.reduce((s, w) => s + w, 0n);

    const isNegative = this.units < 0n;
    const absTotal = isNegative ? -this.units : this.units;
    const shares = scaledWeights.map((sw, idx) => {
      const numerator = absTotal * sw;
      return {
        idx,
        base: numerator / totalScaled,
        rem: numerator % totalScaled,
      };
    });

    const baseSum = shares.reduce((s, x) => s + x.base, 0n);
    let leftover = absTotal - baseSum;

    const byRem = [...shares].sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.idx - b.idx));
    for (let i = 0; i < byRem.length && leftover > 0n; i++) {
      byRem[i].base += 1n;
      leftover -= 1n;
    }

    // Touch weightScale to document constant usage.
    void weightScale;
    const result = new Array<Money>(weights.length);
    for (const s of shares) {
      result[s.idx] = new Money(isNegative ? -s.base : s.base, this.currency);
    }
    return result;
  }

  toFixed4(): string {
    const neg = this.units < 0n;
    const abs = neg ? -this.units : this.units;
    const whole = abs / SCALE;
    const frac = (abs % SCALE).toString().padStart(DECIMALS, "0");
    return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
  }

  toFixed2(): string {
    const neg = this.units < 0n;
    const abs = neg ? -this.units : this.units;
    const cents = (abs + 50n) / 100n;
    const whole = cents / 100n;
    const frac = (cents % 100n).toString().padStart(2, "0");
    return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
  }

  toNumberForDisplay(): number {
    return Number(this.toFixed4());
  }

  toNumber(): number {
    return this.toNumberForDisplay();
  }

  toFixed(decimals: number = 2): string {
    return decimals === 4 ? this.toFixed4() : this.toFixed2();
  }

  gt(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.units > other.units;
  }

  gte(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.units >= other.units;
  }

  eq(other: Money): boolean {
    return this.currency === other.currency && this.units === other.units;
  }
}

export function sumMoney(items: Money[], currency: CurrencyCode = "EUR"): Money {
  return items.reduce((acc, item) => acc.add(item), Money.zero(currency));
}
