"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { mergeAppState, type FieldMergeRule } from "./crdt";
import {
  buildAuthRedirectUrl,
  detectRuntimePlatform,
  resolveBillingChannel,
  type BillingChannelInfo,
  type RuntimePlatform,
  type TokenStorageAdapter,
} from "./platform";

export interface SaasBrowserClientOptions<TState extends { updatedAt?: number }> {
  appId: string;
  mergeRules?: Partial<Record<keyof TState, FieldMergeRule>>;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  /** Required for Capacitor, React Native/Expo, and Tauri desktop shells. */
  apiBaseUrl?: string;
  /** Custom URI scheme for native OAuth/OTP callbacks, e.g. "myapp". */
  deepLinkScheme?: string;
  /** Optional native storage adapter (SecureStore, Capacitor Preferences, etc.). */
  storage?: TokenStorageAdapter;
  platformHint?: RuntimePlatform;
}

export interface SaasMePayload {
  appId: string;
  authenticated: boolean;
  suspended?: boolean;
  user: { id: string; email: string | null } | null;
  entitlement: {
    planId: string;
    status: string;
    isPaid: boolean;
    billingWarning: boolean;
    features: Record<string, boolean>;
    quotas: Record<string, number>;
  };
}

export interface SaasBrowserClient<TState extends { updatedAt?: number } = { updatedAt?: number }> {
  readonly appId: string;
  isConfigured(): boolean;
  getSupabase(): SupabaseClient | null;
  getAccessToken(): Promise<string | null>;
  getCurrentUser(): Promise<User | null>;
  signInWithPassword(email: string, password: string): Promise<User>;
  signUpWithPassword(email: string, password: string, displayName?: string): Promise<User>;
  sendEmailOtp(email: string, redirectPath?: string): Promise<void>;
  verifyEmailOtpCode(email: string, token: string, type?: "email" | "recovery"): Promise<User>;
  signInWithOAuth(provider: "google" | "apple" | "github", nextPath?: string): Promise<void>;
  requestPasswordReset(email: string, redirectPath?: string): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  updateEmail(newEmail: string): Promise<void>;
  signOut(scope?: "local" | "global" | "others"): Promise<void>;
  fetchMe(): Promise<SaasMePayload | null>;
  updateProfile(patch: { displayName?: string; avatarUrl?: string }): Promise<boolean>;
  loadAndMergeCloudState(localState: TState): Promise<TState | null>;
  pushCloudState(state: TState, schemaVersion?: number): Promise<boolean>;
  restorePurchases(): Promise<{ restored: boolean; provider: string; planId?: string; billingWarning?: boolean }>;
  getBillingChannel(): BillingChannelInfo;
  deleteAccount(): Promise<void>;
}

export function createSaasBrowserClient<TState extends { updatedAt?: number } = { updatedAt?: number }>(
  options: SaasBrowserClientOptions<TState>,
): SaasBrowserClient<TState> {
  const url = options.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = options.supabaseAnonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const apiBaseUrl = (options.apiBaseUrl ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
  const deepLinkScheme = options.deepLinkScheme ?? process.env.NEXT_PUBLIC_DEEP_LINK_SCHEME ?? "";
  let cached: SupabaseClient | null = null;

  const isConfigured = () => Boolean(url && anonKey);
  const resolveApiUrl = (path: string) => `${apiBaseUrl}${path}`;
  const getPlatform = () => detectRuntimePlatform(options.platformHint);
  const getBillingChannel = () => resolveBillingChannel(getPlatform());
  const redirectUrlFor = (callbackPath = "/api/auth/callback", nextPath?: string) =>
    buildAuthRedirectUrl({
      platform: getPlatform(),
      webOrigin: typeof window !== "undefined" ? window.location.origin : apiBaseUrl || undefined,
      deepLinkScheme: deepLinkScheme || undefined,
      callbackPath,
      nextPath,
    });

  const getSupabase = (): SupabaseClient | null => {
    if (!isConfigured()) return null;
    if (!cached) {
      if (options.storage || typeof document === "undefined") {
        cached = createClient(url, anonKey, {
          auth: {
            storage: options.storage,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
      } else {
        cached = createBrowserClient(url, anonKey);
      }
    }
    return cached;
  };

  const getAccessToken = async (): Promise<string | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  };

  const authHeaders = async (): Promise<Record<string, string>> => {
    const token = await getAccessToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const getCurrentUser = async (): Promise<User | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data } = await sb.auth.getUser();
    return data.user ?? null;
  };

  const signInWithPassword = async (email: string, password: string): Promise<User> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("No user returned");
    return data.user;
  };

  const signUpWithPassword = async (email: string, password: string, displayName?: string): Promise<User> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: displayName ? { data: { display_name: displayName.trim() } } : undefined,
    });
    if (error) throw error;
    if (!data.user) throw new Error("Check your email to confirm your account.");
    return data.user;
  };

  const sendEmailOtp = async (email: string, redirectPath = "/api/auth/callback"): Promise<void> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const res = await fetch(resolveApiUrl("/api/saas/auth"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send-otp",
        email: email.trim(),
        redirectTo: redirectUrlFor(redirectPath),
      }),
    }).catch(() => null);
    if (res && res.ok) return;
    if (res && res.status === 429) throw new Error("Too many code requests. Please wait a bit.");
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectUrlFor(redirectPath) },
    });
    if (error) throw error;
  };

  const verifyEmailOtpCode = async (
    email: string,
    token: string,
    type: "email" | "recovery" = "email",
  ): Promise<User> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const { data, error } = await sb.auth.verifyOtp({ email: email.trim(), token: token.trim(), type });
    if (error) throw error;
    if (!data.user) throw new Error("Verification failed. Check the 6-digit code and try again.");
    return data.user;
  };

  const signInWithOAuth = async (provider: "google" | "apple" | "github", nextPath = "/learn"): Promise<void> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const redirectTo = redirectUrlFor("/api/auth/callback", nextPath);
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw error;
  };

  const requestPasswordReset = async (email: string, redirectPath = "/api/auth/callback?next=/login?mode=reset"): Promise<void> => {
    const res = await fetch("/api/saas/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "forgot-password",
        email: email.trim(),
        redirectTo: typeof window !== "undefined" ? `${window.location.origin}${redirectPath}` : undefined,
      }),
    }).catch(() => null);
    if (res && res.ok) return;
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured. Using local offline mode.");
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: typeof window !== "undefined" ? `${window.location.origin}${redirectPath}` : undefined,
    });
    if (error) throw error;
  };

  const updatePassword = async (newPassword: string): Promise<void> => {
    if (newPassword.length < 8) throw new Error("Password must be at least 8 characters.");
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured.");
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  const updateEmail = async (newEmail: string): Promise<void> => {
    const sb = getSupabase();
    if (!sb) throw new Error("Auth is not configured.");
    const { error } = await sb.auth.updateUser({ email: newEmail.trim() });
    if (error) throw error;
  };

  const signOut = async (scope: "local" | "global" | "others" = "local"): Promise<void> => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut({ scope });
  };

  const fetchMe = async (): Promise<SaasMePayload | null> => {
    try {
      const headers = await authHeaders();
      const res = await fetch("/api/saas/me", { headers, cache: "no-store" });
      if (!res.ok) return null;
      return (await res.json()) as SaasMePayload;
    } catch {
      return null;
    }
  };

  const updateProfile = async (patch: { displayName?: string; avatarUrl?: string }): Promise<boolean> => {
    const headers = await authHeaders();
    const res = await fetch("/api/saas/user", {
      method: "PATCH",
      headers,
      body: JSON.stringify(patch),
    });
    return res.ok;
  };

  const loadAndMergeCloudState = async (localState: TState): Promise<TState | null> => {
    const headers = await authHeaders();
    const res = await fetch("/api/saas/user", { headers, cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { appState?: { state?: TState } | null };
    const remoteState = json.appState?.state;
    if (!remoteState) return null;
    if (!options.mergeRules) return remoteState;
    return mergeAppState(localState, remoteState, options.mergeRules);
  };

  const pushCloudState = async (state: TState, schemaVersion = 1): Promise<boolean> => {
    const headers = await authHeaders();
    const res = await fetch("/api/saas/user", {
      method: "PUT",
      headers,
      body: JSON.stringify({ state, schemaVersion }),
    });
    return res.ok;
  };

  const restorePurchases = async (): Promise<{ restored: boolean; provider: string; planId?: string; billingWarning?: boolean }> => {
    const headers = await authHeaders();
    const res = await fetch(resolveApiUrl("/api/saas/billing/restore"), { method: "POST", headers });
    if (!res.ok) return { restored: false, provider: "none" };
    const data = (await res.json()) as {
      restored?: boolean;
      provider?: string;
      entitlement?: { planId?: string; billingWarning?: boolean };
    };
    return {
      restored: Boolean(data.restored),
      provider: data.provider ?? "none",
      planId: data.entitlement?.planId,
      billingWarning: data.entitlement?.billingWarning,
    };
  };

  const deleteAccount = async (): Promise<void> => {
    const headers = await authHeaders();
    const res = await fetch(resolveApiUrl("/api/account/delete"), { method: "POST", headers });
    if (!res.ok) throw new Error("Could not delete remote account.");
    await signOut("local").catch(() => undefined);
  };

  return {
    appId: options.appId,
    isConfigured,
    getSupabase,
    getAccessToken,
    getCurrentUser,
    signInWithPassword,
    signUpWithPassword,
    sendEmailOtp,
    verifyEmailOtpCode,
    signInWithOAuth,
    requestPasswordReset,
    updatePassword,
    updateEmail,
    signOut,
    fetchMe,
    updateProfile,
    loadAndMergeCloudState,
    pushCloudState,
    restorePurchases,
    getBillingChannel,
    deleteAccount,
  };
}
