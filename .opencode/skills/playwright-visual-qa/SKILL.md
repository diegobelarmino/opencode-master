---
name: "playwright-visual-qa"
description: "Run visual and functional QA on web UI with the Playwright MCP server or CLI: cover key states and viewports, worst-case data, interactions and keyboard flows, reduced motion, console and network errors, visual snapshots, and accessibility checks, then report findings with screenshot evidence."
---

# Playwright Visual QA

Use after implementing or changing frontend UI to prove it behaves and looks
right across states, viewports, modes, and edge cases. Work against authorized
local, preview, or staging targets only; capture evidence and report observed
results honestly.

## Non-Negotiable Rules

1. **Authorized targets only.** Prefer local dev/preview/staging URLs. Never
   exercise mutating flows (checkout, delete, payments, admin writes) against
   production; default to read-only checks and test accounts.
2. **Check tooling before acting.** Detect whether Playwright MCP (`playwright`)
   is connected, whether the project has `@playwright/test`, and whether
   browsers are installed. Do not run `npx playwright install` or add packages
   without a plan and explicit approval.
3. **Never leak secrets.** Use test credentials from environment/config, never
   print tokens, and mask sensitive areas in screenshots/logs.
4. **Keep tests deterministic.** Use fixed fixtures/seed data, mock or freeze
   time when needed, wait for fonts/images and animations to settle, and avoid
   arbitrary `sleep` calls.
5. **Do not update snapshots blindly.** Only run `--update-snapshots` after
   visually reviewing the diff and confirming the change is intended.
6. **Report only what you observed.** Include command, viewport, state, and
   evidence path for every finding; mark blockers clearly.

## 1. Detect Available Tooling

| Option | How to detect | How to use |
| --- | --- | --- |
| Playwright MCP | `playwright` MCP server connected; inspect actual tool names/schema | Navigate, snapshot, click/type, emulate, screenshot interactively |
| Project Playwright tests | `@playwright/test` dependency, `playwright.config.*`, `tests/` or `e2e/` | Add/run focused specs with `npx playwright test` |
| Playwright CLI screenshot | Project or cached Playwright CLI available | `npx playwright screenshot --viewport-size=375,812 http://localhost:3000 shot.png` (also `--device`, `--full-page`) |
| Codegen | Installed Playwright CLI | `npx playwright codegen` for exploration only, never as production tests |

- Read the Playwright MCP tool list exposed by the session before calling it;
  tool names and arguments come from the live schema, not guesses.
- Check `npx playwright --version` only if Playwright is already a project
  dependency; if a browser launch fails, report the exact missing-browser error
  and the `npx playwright install` command for approval.
- Start the dev/preview server only when needed and allowed. Reuse an existing
  server/URL if present; stop servers you started unless asked to keep them.
- Do not switch branches, edit lockfiles, or run installs as part of QA.

## 2. Plan the QA Matrix

- **Viewports**: mobile ~375×812 (or 390×844), tablet ~768×1024, desktop
  ~1440×900, plus the project's own breakpoints. Check horizontal overflow,
  clipped text, off-screen controls, and safe-area/notch handling for mobile
  web apps.
- **Modes**: light and dark theme; reduced motion
  (`page.emulateMedia({ reducedMotion: "reduce" })` or MCP emulation); high
  zoom/long text where practical.
- **States**: loading/skeleton, empty, error, success, disabled, hover,
  focus-visible, active/pressed, invalid form, pending submit, and long/partial
  content.
- **Worst-case data** (align with `break-ui`): long names and unbreakable
  emails/URLs, one-character names, missing optional fields, zero items and
  huge counts, long labels/translations, non-Latin text/emoji, extreme
  numbers. Use fixtures/dev toggles; never production user data.
- **Interactions**: navigation, dialogs/sheets/menus (open/close, Escape,
  outside click, focus return), forms (valid/invalid/submit/pending/duplicate
  submit), tabs/accordions/dropdowns, tables sorting/filtering/pagination,
  carousels/swipes, drag interactions where present.
- **Keyboard/focus**: Tab order reaches all controls, Enter/Space activate,
  Escape closes overlays, focus ring visible, focus trapped in modals and
  restored on close.
- **Animation**: retrigger/interrupt mid-animation, rapid open/close, exits
  shorter than enters, no layout shift, and reduced-motion behavior (transforms
  disabled, fades brief).

## 3. Run Functional and Interaction Checks

- Prefer role/label-based locators (`getByRole("button", { name: "Save" })`)
  over CSS/XPath; use accessible snapshots to understand page structure.
- Collect console messages, page errors, failed requests, and HTTP ≥ 400
  responses. Separate third-party/analytics noise from app errors and report
  both counts with examples.
- Forms: verify labels are associated, validation errors are visible and
  announced, pending state disables resubmission, and recovery after errors
  works.
- Overlays: verify scroll lock, portal placement/z-index, clipped content,
  Escape/outside close, and focus restoration.
- Check layout metrics in-page when needed (e.g. `scrollWidth <= clientWidth`,
  bounding boxes within viewport, tap targets ≥ 40–44px).
- Exercise at least one invalid/edge path, not only the happy path.

## 4. Visual Snapshots

- Save screenshots to an approved artifact location (for example
  `test-results/qa/<run>/...`). Keep screenshots out of source unless the
  project expects committed snapshots.
- Example Playwright test pattern:

```ts
import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });

test("pricing card handles worst-case content", async ({ page }) => {
  await page.goto("/pricing");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { name: "Pricing" })).toBeVisible();
  await expect(page).toHaveScreenshot("pricing-mobile.png", {
    fullPage: true,
    animations: "disabled",
    maxDiffPixelRatio: 0.01,
    mask: [page.getByTestId("live-counter")],
  });
});
```

- First run creates a baseline only after visual review. Failures produce diff
  images (`*-diff.png`) — inspect them and report the diff rather than updating
  baselines automatically.
- Make snapshots stable: fixed data, deterministic dates, wait for fonts and
  images, mask dynamic content, freeze/disables animations or wait for settle.
- For bug fixes, capture before/after screenshots at the same route, state, and
  viewport to prove the change.

## 5. Accessibility Checks

- Use accessibility/aria snapshots to verify roles, accessible names, and
  states; check heading hierarchy, landmarks, labels, alt text, and
  `aria-*` correctness.
- Run axe/`@axe-core/playwright` or equivalent only if already available in
  the project or MCP; do not add dependencies without approval.
- Automated tooling covers only part of WCAG: always pair it with keyboard,
  focus, zoom, and reduced-motion checks. Never claim full accessibility from a
  clean automated run.

## 6. Report With Evidence

```markdown
## Playwright QA Report — <target> — <scope>

### Environment
- URL/build: ...
- Tool: Playwright MCP | project `npx playwright test` | CLI screenshot
- Browser/viewports: 375x812, 768x1024, 1440x900
- Modes: light, dark, reduced motion

### Matrix
| Area | Viewports | States | Result |
| --- | --- | --- | --- |
| Header/nav | all | default, menu open, focus | PASS/FAIL |
| Checkout form | all | valid, invalid, pending | PASS/FAIL |

### Findings
1. [blocker|major|minor] <issue> — route, viewport, state
   - Steps: ...
   - Evidence: `path/to/screenshot.png`, console/network error, expected vs actual
   - Suggested fix / owner: ...

### Checks run
- `<command>` — PASS/FAIL — observed output summary

### Verdict
- PASS / PASS WITH ISSUES / FAIL / INCONCLUSIVE (missing browser, baseline, or server)

### Next steps
- What remains untested and which agent/skill should handle fixes.
```

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Playwright MCP unavailable | Use project Playwright CLI/tests instead; tell the user how to connect the `playwright` preset; do not install on your own |
| Browser executable missing | Report the exact `npx playwright install` command and wait for approval/plan |
| Flaky screenshot diffs | Wait for fonts/images/settle, mask dynamic regions, pass `animations: "disabled"` or reduced motion; avoid sleeps |
| Dev server not running | Start it via the project script if allowed, wait for the port, and stop it afterward; reuse existing servers |
| MCP lacks a needed capability | Fall back to a focused Playwright test/CLI command rather than guessing API names |
| Auth required | Use test credentials from env/config, never real production logins; redact credentials in artifacts |

## Safety and Hand-off

- Only local/authorized environments; no destructive or production-mutating
  flows; no package or browser installs without approval; no secrets in logs,
  screenshots, or reports.
- Keep QA read-only on source code. Route fixes to `frontend-designer` or an
  OCM implementer with exact findings and evidence.
- Playwright is Apache-2.0 licensed (Microsoft). Reply in the user's language.
