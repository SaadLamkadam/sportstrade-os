import { create } from "zustand";
import { temporal } from "zundo";

export interface UndoState {
  lastActionLabel: string | null;
  revision: number;
  recordAction: (label: string) => void;
  clearAction: () => void;
}

/**
 * Lightweight client undo/redo tracker backed by zustand + zundo temporal middleware.
 * Mirrors server-side snapshot checkpoints stored in tradeStore.
 */
export const useUndoStore = create<UndoState>()(
  temporal(
    (set) => ({
      lastActionLabel: null,
      revision: 0,
      recordAction: (label: string) =>
        set((state) => ({
          lastActionLabel: label,
          revision: state.revision + 1,
        })),
      clearAction: () =>
        set({
          lastActionLabel: null,
          revision: 0,
        }),
    }),
    { limit: 20 },
  ),
);
