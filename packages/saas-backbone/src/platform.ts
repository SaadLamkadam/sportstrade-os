export type RuntimePlatform =
  | "web"
  | "pwa"
  | "capacitor-ios"
  | "capacitor-android"
  | "react-native"
  | "tauri-desktop"
  | "electron-desktop";

export type StoreBillingChannel = "web_stripe" | "apple_iap" | "google_play";

export interface BillingChannelInfo {
  platform: RuntimePlatform;
  channel: StoreBillingChannel;
  /** True ONLY when direct web Stripe Checkout is allowed by store policies. */
  allowDirectWebCheckout: boolean;
  requiresRestorePurchases: boolean;
}

export interface TokenStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

export class MemoryTokenStorage implements TokenStorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export class WebLocalStorageAdapter implements TokenStorageAdapter {
  getItem(key: string): string | null {
    try {
      return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  setItem(key: string, value: string): void {
    try {
      if (typeof globalThis.localStorage !== "undefined") globalThis.localStorage.setItem(key, value);
    } catch {
      // ignore storage errors
    }
  }
  removeItem(key: string): void {
    try {
      if (typeof globalThis.localStorage !== "undefined") globalThis.localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
}

export function detectRuntimePlatform(hint?: RuntimePlatform): RuntimePlatform {
  if (hint) return hint;
  if (typeof globalThis === "undefined") return "web";
  const g = globalThis as Record<string, unknown>;

  if (typeof navigator !== "undefined" && navigator.product === "ReactNative") {
    return "react-native";
  }
  const cap = g.Capacitor as { getPlatform?: () => string; isNativePlatform?: () => boolean } | undefined;
  if (cap?.isNativePlatform?.()) {
    const p = cap.getPlatform?.();
    if (p === "ios") return "capacitor-ios";
    if (p === "android") return "capacitor-android";
  }
  if (g.__TAURI__ || g.__TAURI_INTERNALS__) return "tauri-desktop";
  if (typeof navigator !== "undefined" && /Electron/i.test(navigator.userAgent ?? "")) return "electron-desktop";
  if (typeof window !== "undefined") {
    const mql = window.matchMedia?.("(display-mode: standalone)");
    if (mql?.matches) return "pwa";
  }
  return "web";
}

export function resolveBillingChannel(platform: RuntimePlatform = detectRuntimePlatform()): BillingChannelInfo {
  if (platform === "capacitor-ios") {
    return {
      platform,
      channel: "apple_iap",
      allowDirectWebCheckout: false,
      requiresRestorePurchases: true,
    };
  }
  if (platform === "capacitor-android") {
    return {
      platform,
      channel: "google_play",
      allowDirectWebCheckout: false,
      requiresRestorePurchases: true,
    };
  }
  return {
    platform,
    channel: "web_stripe",
    allowDirectWebCheckout: true,
    requiresRestorePurchases: true,
  };
}

export function buildAuthRedirectUrl(params: {
  platform: RuntimePlatform;
  webOrigin?: string;
  deepLinkScheme?: string;
  callbackPath?: string;
  nextPath?: string;
}): string | undefined {
  const next = params.nextPath ? `?next=${encodeURIComponent(params.nextPath)}` : "";
  const isNative =
    params.platform === "capacitor-ios" ||
    params.platform === "capacitor-android" ||
    params.platform === "react-native" ||
    params.platform === "tauri-desktop";

  if (isNative && params.deepLinkScheme) {
    return `${params.deepLinkScheme}://auth/callback${next}`;
  }
  const base = params.webOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  if (!base) return undefined;
  return `${base.replace(/\/$/, "")}${params.callbackPath ?? "/api/auth/callback"}${next}`;
}
