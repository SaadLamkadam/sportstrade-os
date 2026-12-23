"use client";

import { useEffect } from "react";

/**
 * Loads Bootstrap 5.3 interactive JavaScript (Popper dropdowns, modals,
 * offcanvas drawers, toasts, tabs, and accordions) on the client side only.
 */
export function BootstrapClient() {
  useEffect(() => {
    void import("bootstrap/dist/js/bootstrap.bundle.min.js");
  }, []);

  return null;
}
