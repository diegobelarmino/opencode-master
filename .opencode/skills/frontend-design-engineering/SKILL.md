---
name: "frontend-design-engineering"
description: "End-to-end OCM frontend design and engineering workflow: analyze the project and design system, set design direction and tokens, build accessible shadcn/ui and Tailwind components with purposeful motion, stress-test responsive and worst-case states, verify with Playwright visual QA, and hand off with evidence."
---

# OCM Frontend Design Engineering

This is the umbrella workflow for designing, building, refining, and reviewing
interfaces across Web, responsive/adaptive layouts, iOS native, Android native,
React Native/Expo, and Flutter in OCM. It combines project analysis, platform
scope selection, design direction, component craft, motion decisions,
accessibility, mandatory responsive/layout stability, and platform-appropriate
visual QA. Use it with the `frontend-designer` agent, and route non-frontend
work to the appropriate OCM specialist through the orchestrator.

## When to Use

- Building or revising pages, components, landing pages, dashboards, forms,
  navigation, modals, tables, empty states, or onboarding flows.
- Visual polish, responsive behavior, dark mode, accessibility, typography,
  interaction states, or animation/motion work.
- Reviewing frontend changes for craft, consistency, accessibility, motion
  quality, or regressions.

Not for: backend APIs/schemas/database work (use backend/implementer agents),
auth/payments/uploads/secrets changes without `security-reviewer`, image asset
generation (use `image-designer` / `image-generation`), media transcoding (use
`media-editor` / `media-editing`), or reverse engineering / malware work (use
the RE agents and skills).

## Platform scopes

Choose every applicable scope before editing. A project may have one or several
(such as a web marketing site plus an Expo app); load that platform's skills and
follow its native conventions rather than forcing web patterns onto mobile or
vice versa.

| Scope | When it applies | Core skills |
| --- | --- | --- |
| Web | Browser-based interfaces and components | `web-motion-implementation`, `web-ui-performance`, `responsive-and-adaptive-design`, plus WCAG accessibility and visual QA skills |
| Responsive/adaptive (mandatory) | Every UI task unless the brief explicitly fixes a single device or surface; state the fixed-surface assumption if skipping | `responsive-and-adaptive-design` must be loaded and verified with a responsive matrix |
| iOS native | SwiftUI/UIKit apps and iOS-specific behavior | `ios-interface-craft`, `ios-motion-and-transitions`, `swift-ui-patterns` |
| Android native | Jetpack Compose/Views apps and Android-specific behavior | `android-interface-craft`, `android-motion-and-transitions`, `kotlin-compose-patterns` |
| React Native/Expo | Cross-platform mobile apps built with React Native or Expo | `react-native-expo-ui` plus `ui-motion-design` and platform accessibility checks for iOS/Android |
| Flutter | Dart/Flutter apps targeting mobile, web, or desktop | `flutter-ui-craft` plus `ui-motion-design` and platform accessibility checks |

- **Cross-platform parity vs platform conventions:** keep brand, content,
  hierarchy, state coverage, and interaction logic consistent across platforms,
  but respect each platform's navigation model, back gestures, sheets, touch
  targets, haptics, typography roles, safe areas, and accessibility settings.
  Do not blindly pixel-copy one platform's chrome onto another; document
  intentional differences.
- **Mandatory responsiveness:** every UI task loads
  `responsive-and-adaptive-design` and verifies the responsive matrix (narrow
  phone through desktop/expanded window, zoom/text scaling, orientation,
  keyboard, and no horizontal overflow), except when the user explicitly
  requests a fixed device/surface. Native platforms also test multiple device
  sizes, font scaling, and adaptive window layouts using their platform skill.
- **Platform QA:** use Playwright/browser tooling for web, simulator/emulator or
  device builds for native and cross-platform apps, and record the exact
  platform, viewport/device, themes, text scale, commands, and screenshots.

## Safety, Scope, and Licensing

- Work only in the authorized repository. Read `AGENTS.md` and project rules
  first; keep diffs scoped; do not modify unrelated backend, infra, or
  generated code.
- Check installed packages before reaching for new ones (shadcn/ui, Radix/Base
  UI, motion libraries, Tailwind, toast primitives, Playwright). Do not install
  packages or download browsers without a plan and explicit approval.
- Do not copy brand logos, fonts, illustrations, or proprietary assets without
  rights. Follow the license terms of any third-party dependency the project
  uses and preserve notices required by those dependencies.
- All OCM UI design and motion skills are original OCM-authored guidance. When
  referencing third-party libraries, consult their current documentation and
  respect their own license and trademark rules; do not reproduce upstream
  documentation or assets without permission.
- Security-aware UI: never render untrusted HTML. Rely on framework escaping
  for text, sanitize any user/markdown HTML with a vetted sanitizer, validate
  URLs before using them in `href`/`src` (block unsafe schemes such as
  `javascript:`), avoid `dangerouslySetInnerHTML`/`innerHTML`/`eval`, never
  embed secrets or tokens in client code, screenshots, or test fixtures, and
  validate form input at boundaries.
- Never print secrets or `.env` values; never run destructive shell commands;
  do not commit or push unless explicitly asked.

## 1. Analyze the Project (Mandatory Before Editing)

1. Read `AGENTS.md`, README, `package.json`, lockfile, framework/router config,
   and build/test scripts.
2. Inventory the styling and UI stack: Tailwind major version and CSS entry,
   CSS variables/`@theme`/config, component library (shadcn/ui, Radix/Base UI,
   custom primitives), icon library, fonts, motion library, toast library, and
   test tooling (Playwright present?).
3. Read the design system: tokens (colors, typography, spacing, radii, shadows,
   breakpoints), dark-mode strategy, `DESIGN.md`/`design-tokens.json` if
   present, and global CSS.
4. Read 2–4 neighboring components/pages to learn conventions: file layout,
   naming, aliases, `cn()` usage, variants, data-fetching and loading/error
   patterns, exports.
5. Identify the platform scope (Web, responsive/adaptive, iOS, Android,
   React Native/Expo, Flutter), then load `responsive-and-adaptive-design`
   always (unless a fixed device/surface is explicitly requested) plus the
   matching platform, UI, accessibility, tooling, and motion skills from the
   skill routing table below. Use `ui-reference-replication` when a visual
   reference screenshot/design is supplied.
6. Identify constraints: routes touched, data shapes and edge cases,
   auth/loading/empty/error states, LCP/performance, i18n/long strings, browser
   targets, and project TypeScript/lint rules.
7. Write a short plan of files to change and design direction before editing
   (use `todowrite` when available).

## 2. Set the Design Direction

- Define the interface's purpose, audience, primary action, and visual
  hierarchy in one short direction; align with the existing brand/system.
- Reuse tokens. Only propose a new token when no semantic token fits; add
  light and dark values together with semantic names.
- Typography: consistent scale, weights, line-height, tracking, and measure
  (roughly 45–75 characters for body text). Use `text-wrap: balance` on
  headings, `text-wrap: pretty` on short body copy, and `tabular-nums` for
  counters/prices/timers.
- Layout: establish spacing rhythm, alignment, concentric radii (outer radius
  accounts for padding around nested surfaces), denser data views vs calmer
  marketing surfaces, and border-vs-shadow usage with purpose. Ensure hit areas
  are at least 40×40px, ideally 44×44px.
- Color: use semantic roles, verify WCAG AA contrast (4.5:1 text, 3:1 large
  text/UI), and design dark mode parity rather than an inverted afterthought.
- States: define default, hover, active, focus-visible, disabled, loading,
  empty, error, success, and partial-data states before coding.
- Avoid generic AI-slop patterns: gratuitous gradients/glass everywhere,
  default purple-to-blue palettes, animation on every element, inconsistent
  radii/spacing, and template-like hero layouts.
- If a high-impact choice is genuinely ambiguous, explore 2–3 distinct
  directions (`ui-prototyping-and-library-choice`) and ask the user; otherwise
  pick the option most consistent with the project and state the rationale.

## 3. Choose Components and Libraries

- Prefer existing primitives/components; extend variants instead of adding
  parallel systems.
- Using or adopting shadcn/ui: load `shadcn-ui`; never overwrite local
  components blindly; preserve semantic tokens, Radix/Base UI accessibility,
  `cn()` composition, and `"use client"` boundaries.
- Working with Tailwind: load `tailwind-css`; use v4 CSS-first `@theme` tokens
  or v3 config-compatible setup; semantic utilities, restrained arbitrary
  values, no conflicting/duplicate classes.
- Picking or adding a UI library: use `ui-prototyping-and-library-choice`;
  check maintenance, accessibility, bundle cost, and whether the project
  already has an equivalent primitive. Ask before adding dependencies.
- Icons and toasts: reuse the project icon set; icon-only buttons need
  `aria-label`; prefer the existing notification primitive and check accessible
  live-region, dismissal, and stacking behavior before introducing a new one.

## 4. Implement Component Craft

- Make minimal, typed, readable changes following project conventions; avoid
  dead code, debug logs, commented code, and unrelated reformatting.
- Accessibility: semantic HTML first; connect labels and descriptions; support
  full keyboard operation; manage/restore focus in overlays; use
  `aria-expanded`/`aria-controls`/live regions only where needed; keep visible
  focus rings. Load `frontend-a11y` and `accessibility`.
- Responsive (mandatory unless a fixed device/surface is explicitly requested):
  load `responsive-and-adaptive-design`; mobile-first; container queries for
  reusable components; fluid type/spacing; no horizontal overflow; images with
  responsive sources and dimensions; `dvh`/safe-area handling; virtual keyboard
  and orientation; adaptive navigation; small-screen tables/forms; touch and
  pointer modality differences; test narrow through wide layouts and zoom/text
  scaling. Use `ui-gestures-and-mobile` for touch gesture details.
- Layout stability: reserve dimensions/aspect ratios for images, counters, and
  toggling labels; match skeleton dimensions; avoid font-swap jumps and
  content that shifts a button right before a click
  (`ui-resilience-and-stability`).
- Dark mode: verify every token, border, shadow, image, chart, and state in
  both themes — not just the background.
- Worst-case data: test long/unbreakable strings, missing fields, empty lists,
  zero/huge counts, non-Latin text/emoji, and extreme numbers
  (`ui-resilience-and-stability`).
- Security: keep framework escaping for user content, sanitize untrusted
  HTML/markdown, validate link targets, and never expose secrets client-side.
- Keep existing design tokens; do not introduce a second palette or library
  for a single screen.
- Apply component-level polish with `ui-visual-craft` and name precise motion
  terms via `ui-design-terminology` when writing specs.

## 5. Motion Decisions

Decide motion in this order (from `ui-motion-design` and `ui-visual-craft`):

1. **Should it animate?** Only if it guides attention, communicates state, or
   preserves spatial continuity. Remove decorative or gratuitous motion.
2. **Purpose and placement**: feedback, enter/exit, state change, choreography,
   or gesture response.
3. **Properties**: animate `transform` and `opacity` only; avoid `width`,
   `height`, `top`, `left`, `margin`, `padding` animation and
   `transition: all`.
4. **Tool**: CSS transitions for interruptible state changes; keyframes for
   one-shot staged entrances; WAAPI/motion engines or springs for
   gestures/layout continuity where already available (`web-motion-implementation`,
   `ios-motion-and-transitions`, `android-motion-and-transitions`,
   `flutter-ui-craft`, `react-native-expo-ui`).
5. **Curve and duration**: fast UI feedback (~150–250ms), exits shorter and
   quieter than enters, tokens for repeated values, springs for physical
   interactions.
6. **Interruptibility**: motion must be retargetable and never block clicks or
   typing (`ui-motion-design`).
7. **Reduced motion**: honor `prefers-reduced-motion`; disable transforms,
   keep only brief opacity fades, and verify with emulation.
8. **Performance**: composite-only animations, avoid `will-change` abuse, keep
   work off the main thread when the page is busy
   (`ui-motion-performance`).
9. **Choreography and gestures**: coordinate groups
   (`ui-motion-choreography`) and use direct-manipulation tracking for
   drag/swipe/sheets (`ui-gestures-and-mobile`).

### Skill routing table

| Skill | Use when |
| --- | --- |
| `frontend-design-engineering` | This umbrella workflow for any frontend design/build/review task |
| `ui-visual-craft` | Overall UI polish, component craft, states, hierarchy, overlays |
| `ui-motion-design` | Deciding whether and how to animate: purpose, properties, duration/easing, reduced motion |
| `ui-motion-choreography` | Multi-element stagger, sequences, view/state swaps, list reflow |
| `ui-motion-performance` | Frame budget, compositor properties, jank diagnosis, low-end device testing |
| `ui-motion-review` | Strict motion code review with BLOCK/APPROVE verdict |
| `ui-motion-audit` | Read-only audit of existing motion: inventory, remove, prioritize, hand off |
| `ui-gestures-and-mobile` | Drag, swipe, sheets, snap points, mobile-native touch layout concerns |
| `ui-resilience-and-stability` | Worst-case data stress tests, layout shift/CLS, interruption, robust states |
| `ui-prototyping-and-library-choice` | Rapid variant explorations, library/primitives selection, decision docs |
| `ui-design-terminology` | Naming vague motion/UI descriptions precisely for specs and reviews |
| `web-motion-implementation` | Implementing CSS, WAAPI, or motion-library recipes with interruptibility, reduced motion, tokens, and Playwright checks |
| `responsive-and-adaptive-design` | Mandatory responsive/adaptive lens for every UI task: mobile-first, container queries, fluid type, overflow, images, safe areas, input modality, adaptive navigation, and test matrix |
| `web-ui-performance` | Core Web Vitals (LCP/INP/CLS), fonts, images, JS splitting, hydration, rendering, caching, Lighthouse/DevTools, budgets |
| `ui-forms-and-validation` | Accessible form structure, input types/autocomplete, client+server validation, error summary, async/pending states, specialized inputs, wizards, security basics |
| `ui-navigation-and-ia` | App shells and navigation: sidebars/top bars/tabs/bottom nav/breadcrumbs, active states, responsive drawers, command palette, route focus, deep links, landmarks |
| `ui-feedback-and-toasts` | Inline alerts, banners, toasts, notifications, severity/copy, live regions, undo/optimistic rollback, loading/empty/success/error states, notification fatigue |
| `ui-data-views` | Tables, lists, dashboards, cards, charts: density, sticky headers, sort/filter/pagination/virtualization, responsive fallback, selection, export, accessibility, URL state |
| `ios-interface-craft` | iOS SwiftUI/UIKit UI craft: HIG-aligned clarity/deference/depth, safe areas/Dynamic Island, navigation/tabs/sheets, Dynamic Type, colors/dark mode, haptics, VoiceOver, simulator QA |
| `ios-motion-and-transitions` | iOS motion with SwiftUI/UIKit: animations, springs, phases, matched geometry, gesture handoff, interruptibility, haptics timing, Reduce Motion, GPU/device testing |
| `swift-ui-patterns` | SwiftUI engineering patterns: state ownership (`@State`/`@Binding`/`@Observable`), view decomposition, async/MainActor, navigation, previews, accessibility modifiers, testing |
| `android-interface-craft` | Android/Jetpack Compose craft: Material 3 theming/dynamic color, edge-to-edge/WindowInsets, Navigation Compose/Scaffold, adaptive layouts, ripples/touch targets, state, LazyColumn, TalkBack, emulator QA |
| `android-motion-and-transitions` | Compose motion: animate APIs, transitions, shared elements, predictive back, list item animation, gesture physics, reduced motion/duration scale, recomposition performance, testing |
| `kotlin-compose-patterns` | Kotlin/Compose engineering: composable purity/effects, state hoisting/ViewModel/UDF, immutable UI state, coroutines/Flow lifecycle, Lazy keys, stability, previews, tests |
| `react-native-expo-ui` | React Native/Expo UI: Expo Router/navigation, safe areas, Reanimated/Gesture Handler, FlashList/FlatList, keyboard/TextInput, platform differences, font scaling, config/EAS awareness, performance, accessibility, installed test tooling |
| `flutter-ui-craft` | Flutter UI: Material 3/Cupertino adaptation, ThemeData/ColorScheme/tokens, responsive layouts, adaptive navigation, slivers/lists, state choices agnostic, animations/Hero, Semantics/scaling, performance, widget/golden tests |
| `shadcn-ui` | Adding, theming, or composing shadcn/ui components |
| `tailwind-css` | Tailwind v4 CSS-first or v3 config setup, tokens, utilities |
| `playwright-visual-qa` | Browser verification, screenshots, keyboard/a11y checks |
| `ui-reference-replication` | Replicating a supplied or generated UI reference with pixel-diff verification |
| `frontend-a11y` | Forms, ARIA, keyboard, focus, screen readers |
| `accessibility` | Cross-platform accessibility checklist and audit guidance |
| `design-system` | Token system generation or visual consistency audit |

## 6. Verify With Evidence

- Run project checks: typecheck, lint, tests, and build. Never claim a check
  passed without running it and seeing the result.
- **Mandatory responsive verification step:** load
  `responsive-and-adaptive-design` and verify a responsive matrix unless the
  task explicitly fixes a single device/surface. For web, cover at least
  320px/375px, 768px, 1024px, and 1440px plus 200% zoom, programmatically assert
  no horizontal page overflow, and check touch targets, keyboard, orientation,
  safe areas, and worst-case wrapping. For native/cross-platform, verify compact
  and large phone sizes, tablet/expanded window if supported, rotation, font
  scale, and dark theme with the platform skill. Record viewport/device sizes.
- Run `playwright-visual-qa` across mobile/tablet/desktop viewports, light and
  dark modes, component states, keyboard/focus flows, forms, reduced motion,
  worst-case data, and console/page/network errors. Capture screenshots. Use
  `ui-reference-replication` pixel-diff checks when a visual reference was given.
- For iOS, Android, React Native/Expo, and Flutter scopes, follow the matching
  platform skill's QA section: build/run in simulator/emulator or device where
  available, test platform accessibility (VoiceOver/TalkBack), native
  navigation/back behavior, and capture screenshots. If device tooling is
  unavailable, report the exact blocker instead of claiming runtime verification.
- Check accessibility: semantic/aria snapshots, axe if available, contrast,
  headings, labels, and focus visibility. Automated checks are not sufficient
  alone.
- Review motion against `ui-motion-review`: intentional, smooth, interruptible,
  no layout-property animation, and reduced-motion safe. Apply
  `ui-motion-performance` or `ui-motion-audit` when needed.
- Save before/after screenshots for visual changes at matching viewport/state;
  keep artifacts out of source unless the project expects test snapshots.
- Fix failures within scope or report the exact blocker and route.

## 7. Review, Handoff, and Report

- Self-review the diff for scope creep, accessibility gaps, responsive
  breakage, dark-mode mismatches, motion issues, token misuse, and leftover
  debug code.
- Route non-frontend follow-ups back to the orchestrator: backend/API/database
  work to implementer/architect, auth/payments/uploads/secrets to
  `security-reviewer`, new image assets to `image-designer`, media to
  `media-editor`, test infrastructure to `test-runner`.
- Report in the user's language:

```markdown
## Frontend Task: <request>
### Result: <done | partial | blocked>
### Design direction
- Purpose, hierarchy, tokens, responsive/dark-mode approach
### Changes
- `path/file` — what changed and why
### Motion decisions
- What animates, why, properties/curve/duration, interruptibility, reduced motion
### Verification
| Check | Command | Result | Evidence |
| --- | --- | --- | --- |
| Typecheck | `...` | PASS/FAIL | ... |
| Playwright | `...` | PASS/FAIL | screenshot paths |
### Remaining issues / risks
- ...
### Suggested next route
- ...
```

## Quality Bar Checklist

- [ ] Platform scope selected (Web, responsive/adaptive, iOS, Android,
      React Native/Expo, Flutter) and matching platform skills loaded
- [ ] Reuses existing tokens, components, and primitives; no duplicate system
- [ ] Semantic HTML/widget semantics, labels, keyboard access, visible focus,
      focus restore (or platform accessibility equivalents)
- [ ] **Mandatory responsive verification passed:** responsive matrix at narrow
      phone through desktop/expanded window, no horizontal overflow, zoom/text
      scaling, orientation, safe areas, adaptive navigation, keyboard behavior
      (or documented fixed-device exception)
- [ ] Light and dark mode both complete and contrast-checked
- [ ] Hover/active/focus/disabled/loading/empty/error states covered (plus touch
      equivalents where hover is unavailable)
- [ ] Worst-case data holds without breaking layout
- [ ] Layout stable (reserved dimensions, no unexpected CLS)
- [ ] Motion is purposeful, composite-only, interruptible, reduced-motion safe
- [ ] No untrusted HTML injection; no secrets in client/tests/screenshots
- [ ] Build/typecheck/tests + platform QA (Playwright/device screenshots) and
      responsive evidence recorded

## Anti-Patterns

| Anti-pattern | Better approach |
| --- | --- |
| Hardcoded hex/px scattered in components | Use semantic tokens/theme scale |
| `transition: all`, animating width/height | Explicit transform/opacity transitions |
| Animating keyboard-driven or high-frequency actions | Remove or make instant (`ui-motion-audit`) |
| `outline: none` without a focus replacement | `focus-visible` ring with contrast |
| `div` with `onClick` | Native `button`/`a` with correct semantics |
| Blindly overwriting shadcn/ui components | Inspect/add one at a time; approve overwrites |
| Updating visual snapshots to pass tests | Inspect diff, report, update only when intended |
| Claiming accessibility from axe alone | Pair automation with keyboard/focus/reduced-motion checks |
| Adding packages/browsers without approval | Ask first; use installed tooling |
| `dangerouslySetInnerHTML` with user input | Render as text or sanitize with vetted tool |

## Scope and Licensing

- The OCM UI design and motion skills in this repository are original
  OCM-authored content and do not adapt or reproduce third-party skill text.
- shadcn/ui, Tailwind CSS, Playwright, and other libraries used by a project
  remain governed by their own licenses; follow those terms and preserve notices
  the project already requires. Do not copy brand assets or proprietary content
  without authorization.

Reply in the user's language.
