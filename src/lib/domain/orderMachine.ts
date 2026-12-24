import { createMachine, getNextSnapshot } from "xstate";
import { getShortestPaths } from "@xstate/graph";

export type OrderLifecycleState =
  | "QUOTED"
  | "HOLD_REVIEW"
  | "CONFIRMED"
  | "PICKING"
  | "PACKED"
  | "SHIPPED"
  | "INVOICED"
  | "PAID"
  | "RMA_RETURNED"
  | "CANCELLED";

export type OrderLifecycleEvent =
  | { type: "APPROVE_ORDER" }
  | { type: "HOLD_ORDER" }
  | { type: "ASSIGN_WAVE" }
  | { type: "PACK_ORDER" }
  | { type: "SHIP_ORDER" }
  | { type: "ISSUE_INVOICE" }
  | { type: "RECORD_PAYMENT" }
  | { type: "LOG_RETURN" }
  | { type: "CANCEL_ORDER" };

/**
 * Strict physical fulfillment statechart:
 * CONFIRMED and PICKING cannot skip directly to SHIPPED.
 * Every order must traverse CONFIRMED -> PICKING -> PACKED -> SHIPPED.
 */
export const orderLifecycleMachine = createMachine({
  id: "omnichannelOrder",
  initial: "QUOTED",
  states: {
    QUOTED: {
      on: {
        APPROVE_ORDER: "CONFIRMED",
        HOLD_ORDER: "HOLD_REVIEW",
        CANCEL_ORDER: "CANCELLED",
      },
    },
    HOLD_REVIEW: {
      on: {
        APPROVE_ORDER: "CONFIRMED",
        CANCEL_ORDER: "CANCELLED",
      },
    },
    CONFIRMED: {
      on: {
        ASSIGN_WAVE: "PICKING",
        CANCEL_ORDER: "CANCELLED",
      },
    },
    PICKING: {
      on: {
        PACK_ORDER: "PACKED",
        CANCEL_ORDER: "CANCELLED",
      },
    },
    PACKED: {
      on: {
        SHIP_ORDER: "SHIPPED",
      },
    },
    SHIPPED: {
      on: {
        ISSUE_INVOICE: "INVOICED",
        LOG_RETURN: "RMA_RETURNED",
      },
    },
    INVOICED: {
      on: {
        RECORD_PAYMENT: "PAID",
        LOG_RETURN: "RMA_RETURNED",
      },
    },
    PAID: {
      on: {
        LOG_RETURN: "RMA_RETURNED",
      },
    },
    RMA_RETURNED: {
      type: "final",
    },
    CANCELLED: {
      type: "final",
    },
  },
});

export function transitionOrderState(
  current: OrderLifecycleState,
  event: OrderLifecycleEvent,
): { valid: boolean; nextState: OrderLifecycleState; reason?: string } {
  const baseSnapshot = orderLifecycleMachine.resolveState({ value: current });
  const next = getNextSnapshot(orderLifecycleMachine, baseSnapshot, event);
  const nextVal = String(next.value) as OrderLifecycleState;
  if (nextVal === current) {
    return {
      valid: false,
      nextState: current,
      reason: `Event ${event.type} is not allowed from state ${current}.`,
    };
  }
  return { valid: true, nextState: nextVal };
}

export function getOrderMachinePaths() {
  const paths = getShortestPaths(orderLifecycleMachine);
  return paths.map((p) => ({
    state: String(p.state.value) as OrderLifecycleState,
    steps: p.steps.map((s) => s.event.type),
  }));
}
