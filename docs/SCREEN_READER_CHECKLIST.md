# Manual Screen-Reader Verification Checklist

> Status: **MANUAL AUDIT CHECKLIST (NOT MEASURED)**
> Automated axe-core WCAG 2.2 AA scans run in Playwright (`npm run test:e2e`), but automated checks do not replace manual testing with VoiceOver (macOS/iOS) or NVDA (Windows).

## Checklist Items

1. **Landmarks & Skip Navigation**
   - Verify a single `<main>` landmark, `<nav aria-label="...">` navigation, and working "Skip to main content" link.
2. **Headings Hierarchy**
   - Confirm each page has one `<h1>` matching the document title and logical `<h2>` -> `<h3>` nesting.
3. **Tables & Tabular Data**
   - Verify every data table includes a `<caption>` (visible or `.visually-hidden`) and `<th scope="col">` headers.
4. **Forms & Validation Errors**
   - Confirm every input has an explicit `<label htmlFor="...">`.
   - Trigger an invalid quantity or missing field and verify the error summary announces via `role="alert"`.
5. **Dialogs & Keyboard Shortcuts**
   - Press `?` to open the Keyboard Shortcuts modal; verify focus stays inside, `Escape` closes it, and keyboard users can navigate `g o`, `g i`, `g w`.
6. **Live Regions & Status Toasts**
   - Confirm checkout and order state changes announce through `role="status"` without stealing focus.
7. **Mobile 360px Reflow**
   - Verify no horizontal page overflow at `360x740` and all primary action buttons remain >= 44px touch targets where applicable.
