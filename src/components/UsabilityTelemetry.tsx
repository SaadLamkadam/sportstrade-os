"use client";

import { useEffect } from "react";
import { onCLS, onINP, onLCP } from "web-vitals";

export interface TelemetryMetrics {
  clicks: number;
  keystrokes: number;
  fittsTravelPx: number;
  rageClicks: number;
  deadClicks: number;
  cmdkCount: number;
  undoCount: number;
  inpMs: number;
  lcpMs: number;
  cls: number;
  updatedAtUtc: string;
}

const STORAGE_KEY = "sportstrade-usability-telemetry";

export function readTelemetry(): TelemetryMetrics {
  if (typeof window === "undefined") {
    return {
      clicks: 0,
      keystrokes: 0,
      fittsTravelPx: 0,
      rageClicks: 0,
      deadClicks: 0,
      cmdkCount: 0,
      undoCount: 0,
      inpMs: 0,
      lcpMs: 0,
      cls: 0,
      updatedAtUtc: new Date().toISOString(),
    };
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as TelemetryMetrics;
  } catch {
    // ignore storage errors
  }
  return {
    clicks: 0,
    keystrokes: 0,
    fittsTravelPx: 0,
    rageClicks: 0,
    deadClicks: 0,
    cmdkCount: 0,
    undoCount: 0,
    inpMs: 0,
    lcpMs: 0,
    cls: 0,
    updatedAtUtc: new Date().toISOString(),
  };
}

export function writeTelemetry(patch: Partial<TelemetryMetrics>) {
  if (typeof window === "undefined") return;
  const current = readTelemetry();
  const next: TelemetryMetrics = {
    ...current,
    ...patch,
    updatedAtUtc: new Date().toISOString(),
  };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function UsabilityTelemetry() {
  useEffect(() => {
    let lastX = 0;
    let lastY = 0;
    let lastClickTs = 0;

    const onClick = (e: MouseEvent) => {
      const m = readTelemetry();
      const now = Date.now();
      const dx = lastX ? e.clientX - lastX : 0;
      const dy = lastY ? e.clientY - lastY : 0;
      const dist = Math.round(Math.hypot(dx, dy));
      const isRage = now - lastClickTs < 400 && Math.abs(dx) < 16 && Math.abs(dy) < 16;
      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(target?.closest("a, button, input, select, textarea, summary, [role='button'], [role='tab']"));
      lastX = e.clientX;
      lastY = e.clientY;
      lastClickTs = now;
      writeTelemetry({
        clicks: m.clicks + 1,
        fittsTravelPx: m.fittsTravelPx + dist,
        rageClicks: m.rageClicks + (isRage ? 1 : 0),
        deadClicks: m.deadClicks + (isInteractive ? 0 : 1),
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const m = readTelemetry();
      writeTelemetry({
        keystrokes: m.keystrokes + 1,
        cmdkCount: m.cmdkCount + ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" ? 1 : 0),
        undoCount: m.undoCount + ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" ? 1 : 0),
      });
    };

    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown, true);

    onINP((metric) => writeTelemetry({ inpMs: Math.round(metric.value) }));
    onLCP((metric) => writeTelemetry({ lcpMs: Math.round(metric.value) }));
    onCLS((metric) => writeTelemetry({ cls: Math.round(metric.value * 1000) / 1000 }));

    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  return null;
}
