"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const STORAGE_KEY = "sportstrade.shortcuts.dismissed";

export interface KeyboardShortcutsProps {
  onOpenSearch?: () => void;
  onUndo?: () => void;
  undoAvailable?: boolean;
}

export function KeyboardShortcuts({ onOpenSearch, onUndo, undoAvailable = false }: KeyboardShortcutsProps = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const gPendingRef = useRef(false);
  const gTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() ?? "";
      const isEditable =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape" && open) {
        setOpen(false);
        try {
          window.localStorage.setItem(STORAGE_KEY, "1");
        } catch {
          // ignore storage errors
        }
        return;
      }

      if (e.key === "g") {
        gPendingRef.current = true;
        if (gTimerRef.current) clearTimeout(gTimerRef.current);
        gTimerRef.current = setTimeout(() => {
          gPendingRef.current = false;
        }, 1200);
        return;
      }

      if (gPendingRef.current) {
        gPendingRef.current = false;
        if (e.key === "o") {
          e.preventDefault();
          router.push("/orders");
        } else if (e.key === "i") {
          e.preventDefault();
          router.push("/inventory");
        } else if (e.key === "w") {
          e.preventDefault();
          router.push("/wms");
        }
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        if (onOpenSearch) {
          onOpenSearch();
        } else {
          const findBtn = document.querySelector<HTMLButtonElement>("[data-shortcut-search]");
          findBtn?.click();
        }
      } else if (e.key === "n") {
        const primaryBtn = document.querySelector<HTMLElement>("main .btn-primary");
        if (primaryBtn) {
          primaryBtn.focus();
        }
      } else if (e.key === "u" && undoAvailable && onUndo) {
        e.preventDefault();
        onUndo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (gTimerRef.current) clearTimeout(gTimerRef.current);
    };
  }, [open, router, onOpenSearch, onUndo, undoAvailable]);

  if (!open) return null;

  return (
    <div
      className="modal d-block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcut-modal-title"
      style={{ background: "rgba(15, 39, 68, 0.55)", zIndex: 1080 }}
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content shadow">
          <div className="modal-header">
            <h2 id="shortcut-modal-title" className="modal-title h5 mb-0">
              Keyboard Shortcuts
            </h2>
            <button
              type="button"
              className="btn-close"
              aria-label="Close keyboard shortcuts"
              onClick={() => setOpen(false)}
            />
          </div>
          <div className="modal-body">
            <table className="table table-sm align-middle mb-0">
              <caption className="visually-hidden">Available keyboard shortcuts</caption>
              <tbody>
                <tr><td><kbd>?</kbd></td><td>Open or close this shortcut sheet</td></tr>
                <tr><td><kbd>g</kbd> then <kbd>o</kbd></td><td>Go to Orders &amp; Invoicing</td></tr>
                <tr><td><kbd>g</kbd> then <kbd>i</kbd></td><td>Go to Stock by Size (Inventory)</td></tr>
                <tr><td><kbd>g</kbd> then <kbd>w</kbd></td><td>Go to Picking &amp; Returns (WMS)</td></tr>
                <tr><td><kbd>/</kbd></td><td>Open global search</td></tr>
                <tr><td><kbd>n</kbd></td><td>Focus primary action button</td></tr>
              </tbody>
            </table>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
