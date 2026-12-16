---
name: ui-prototyping-and-library-choice
description: Build rapid UI prototypes with distinct variants and a switcher, choose UI primitives and libraries from project constraints, name motion effects with precise vocabulary for clear specs, avoid unnecessary dependencies, and document decisions.
---

# UI Prototyping and Library Choice

Use this skill when design direction is ambiguous, when comparing UI approaches,
or when choosing a library or primitive to adopt. The goal is informed, low-risk
decisions and clear specs, not endless option lists.

## Rapid prototyping with distinct variants

### When to prototype

- An important layout, interaction, or visual direction has multiple plausible
  answers and the user should choose before a full build.
- A dense component (dashboard, editor, pricing, onboarding) benefits from
  comparing 2–3 structural approaches.
- Do not prototype trivial styling tweaks or anything the design system answers.

### How to build variants

- Create 2–3 **genuinely distinct** variants, not near-duplicates with color
  swaps. Differ in structure, hierarchy, density, or interaction model.
- Keep each variant self-contained and switchable in the existing app (query
  param, local toggle, or dev-only switcher). Respect project routing and styling
  conventions; avoid polluting production routes.
- Reuse realistic data shapes and worst-case content so differences are honest;
  keep variants accessible and functional enough to judge interactions, focus,
  keyboard, and responsive behavior.
- Label each variant with its direction and tradeoff (e.g., "A: dense table",
  "B: card grid"). Make the switcher obvious and non-production by default;
  clean up after the decision unless the project wants a demo/storybook.
- Do not install new libraries or fetch assets just for a prototype without
  approval.

### Presenting the choice

- Capture screenshots at relevant viewports (and dark mode if applicable) for
  each variant.
- Summarize tradeoffs against project goals: scanability, density, mobile
  behavior, accessibility, implementation cost, consistency with existing
  patterns.
- Recommend one option with reasoning, then ask for a decision. Do not force a
  preference when the user's context should decide.

## Choosing UI primitives and libraries

Start from project constraints: framework/version, styling system, TypeScript/
lint rules, existing primitives, accessibility requirements, bundle budget,
browser/device targets, SSR/client boundaries, team familiarity, and whether an
equivalent solution already exists.

Evaluate candidates (toasts, drawers/sheets, menus/popovers, dialogs, command
palettes, charts, forms/validation, state/data fetching, tables, animation):

- **Existing coverage:** can installed primitives or the component system do
  this with styling/composition? Prefer extension over addition.
- **Accessibility:** keyboard interaction, focus management, ARIA semantics,
  screen-reader behavior, reduced-motion support. Prefer robust primitives over
  hand-rolled overlays.
- **Maintenance:** release cadence, issue responsiveness, ecosystem fit, docs
  quality, TypeScript support, breaking-change history.
- **Bundle/performance:** tree-shakeable, reasonable size, no heavy transitive
  dependencies; check charting/animation libraries especially.
- **Styling fit:** works with project tokens and Tailwind/CSS setup without
  fighting styles; supports theming and dark mode.
- **Framework fit:** SSR-safe, client-boundary behavior, RSC compatibility, React
  Native/Expo compatibility where relevant.
- **Licensing/security:** compatible license/notice obligations; lean dependency
  surface, actively maintained, no known critical advisories; avoid libraries
  that encourage unsafe patterns.
- **Migration/exit cost:** how coupled will the app become? Prefer wrappers and
  local abstraction where practical.

### Decision practices

- Prefer the platform and installed packages first; adding a dependency needs
  justification (capability gap, accessibility risk, maintenance burden, or large
  time savings). Do not mix libraries for the same primitive unless documented;
  prefer a focused library over a large all-in-one framework.
- Ask before installing packages, changing lockfiles, or downloading browsers.
- **Charts:** consider whether simple SVG/CSS suffices; otherwise choose
  maintainable libraries with accessible summaries/tables and stable sizing.
- **Forms:** pair accessible validation and clear errors with the chosen
  resolver/state approach; avoid unnecessary abstraction for small forms.
- **Toasts:** prefer the existing notification primitive; ensure accessible live
  regions, dismissal, no overlap with critical content, and sane stacking/limits.
- **State/data:** use the established pattern before adding a store or query
  layer; keep server/client boundaries clean.

### Documenting the decision

- Record context, options considered, why chosen, alternatives rejected,
  license/notice obligations if any, and migration/exit notes in the project
  doc/decision note. Note wrappers around third-party primitives so changes stay
  localized; keep docs factual and avoid copying marketing claims.

## Naming motion effects precisely

Use plain, precise vocabulary so specs, reviews, and tickets are unambiguous.
Map vague descriptions to a term and concrete behavior.

- **Enter / exit**: how an element appears or disappears. **Fade**: opacity change
  without spatial movement.
- **Scale / pop**: transform scale change; specify start/end scale and anchoring.
- **Slide**: translate along an axis; specify direction and distance.
- **Sheet / drawer**: edge panel, often draggable with snap points.
- **Morph / shared-element**: one element appears to transform into another across
  states or views.
- **State swap / view swap**: content changes in a fixed container; specify
  crossfade vs directional slide. **Crossfade**: outgoing and incoming fade
  through each other.
- **Stagger**: per-item sequential delay; specify per-item delay and total cap.
  **Overlap**: starting the next motion before the previous finishes.
- **Spring**: physics-based easing (stiffness/damping/mass); specify overshoot.
  **Easing / curve**: timing curve for non-spring motion. **Keyframes**: multi-step
  timeline animation.
- **Layout animation**: animating between positions/sizes via transforms (FLIP).
- **Rubber-band**: resisting motion beyond bounds. **Momentum / decay**: continued
  motion after release based on velocity.
- **Parallax**: layers moving at different rates relative to scroll/pointer.
- **Focus ring**: visible focus indicator; specify color, width, offset.
  **Press feedback**: immediate active-state cue.
- **Reduced motion**: fallback when `prefers-reduced-motion: reduce`.

### Writing an unambiguous motion spec

Include trigger, element, purpose, properties, from/to values, duration, easing
or spring parameters, delay/sequence, interruption behavior, reduced-motion
behavior, and acceptance evidence. Avoid vague words like "snappy", "smooth",
"bouncy", or "fancy" without concrete values.

## Checklist

- [ ] Prototypes distinct, realistic, switchable, non-production; tradeoffs shown
- [ ] Library choice grounded in constraints, a11y, maintenance, bundle, license
- [ ] Existing primitives preferred; new dependency justified and approved
- [ ] Decision documented with alternatives; motion effects named precisely
