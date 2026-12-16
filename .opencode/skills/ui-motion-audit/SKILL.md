---
name: ui-motion-audit
description: Read-only audit of an existing codebase's motion: inventory animations, identify noisy or unnecessary motion to remove, find missing high-value motion opportunities, prioritize recommendations with exact file references and proposed values, and hand off to implementers.
---

# UI Motion Audit

Use this skill to survey an existing codebase's animation and motion code and
produce a prioritized, evidence-backed plan. This skill is **read-only**: do not
edit source files. Deliver actionable recommendations for an implementer or
frontend designer to execute.

## Scope and inputs

- Identify the app stack: styling system (Tailwind/CSS modules/CSS-in-JS),
  animation libraries, component primitives, design tokens, and test tooling.
- Locate motion sources: CSS `transition`/`animation`/`@keyframes`, utility
  classes, Tailwind motion utilities, inline styles, animation hooks/props,
  library components (modals, drawers, menus, toasts, lists), and gesture
  handlers.
- Note high-traffic surfaces first: navigation, forms, lists, dialogs, menus,
  data tables, onboarding, and dashboards.

## Step 1 — Inventory motion

Build a table of every notable motion site:

| Location (file:line) | Element/action | Trigger | Properties | Duration/easing | Purpose (or unknown) | Notes |
| --- | --- | --- | --- | --- | --- | --- |

- Include global definitions (tokens, theme, shared transition classes) and
  component-level overrides.
- Capture loops, staged entrances, skeletons/spinners, gesture-driven motion,
  and scroll effects.
- Group duplicated patterns to spot inconsistent durations/easings.
- Flag sites where motion is accidental (`transition-all`, inherited transitions,
  library defaults).

## Step 2 — Identify motion to remove

Recommend removal when motion:

- Is purely decorative or continuous and distracts from content (ambient
  gradients, floating blobs, constantly pulsing elements).
- Runs on high-frequency or repeated interactions: typing, list hover, row
  hover, scroll-linked JS, tab switches that are navigational, keyboard actions.
- Adds perceived latency: slow exits, delayed entrances before content is
  readable, page-load choreography that blocks interaction.
- Repeats the same feedback in multiple places, creating noise.
- Fights accessibility: cannot be paused/disabled, ignores reduced motion, or
  triggers large motion without purpose.

For each removal, state the file/line, why it hurts, and the static replacement
(instant state, subtle color/opacity only, or nothing).

**Removal guidance by category:**

- *Decorative*: delete or gate behind an explicit setting; prefer static polish.
- *High-frequency*: strip transition delay/animation; keep instant visual state.
- *Keyboard-triggered*: remove or reduce to zero-delay state change.
- *Navigation*: replace staggered page reveals with fast, minimal continuity or
  none.

## Step 3 — Find high-value opportunities

Look for places where motion would genuinely improve clarity or continuity, but
be conservative:

- State changes with no transition feedback where continuity would help.
- Overlays/popovers/menus/drawers opening from an unrelated center instead of
  their trigger.
- Lists where add/remove/reorder jumps abruptly and a short enter/exit/reflow
  would clarify.
- Route/view swaps that could use a brief crossfade/directional continuity.
- Loading transitions that jump or shift layout (connect to stability work).
- Error/success feedback that is visually ambiguous without a small cue.
- Gesture surfaces that need 1:1 tracking and settle behavior.

For each opportunity, specify exact element, trigger, purpose, proposed
property set, duration/easing, and reduced-motion behavior. Avoid recommending
page-load cascades or motion on high-frequency controls.

## Step 4 — Prioritize

Classify recommendations:

- **P1 Critical**: layout-property animations causing jank, blocking
  transitions, missing reduced-motion handling, animations gating content, or
  broken exit cleanup.
- **P2 High value**: removals of noisy/high-frequency motion; high-impact
  continuity fixes in key flows; jank fixes with evidence.
- **P3 Polish**: consistency/token alignment, small enter/exit improvements,
  subtle feedback refinements.
- **P4 Optional**: direction experiments or low-traffic enhancements.

Estimate effort (small/medium/large) and risk, and note dependencies (design
tokens, shared utilities, tests).

## Step 5 — Produce the implementation plan

For each item include:

- **File references**: exact paths and line numbers (or component names if lines
  are unstable).
- **Current behavior** and **problem**.
- **Proposed change** with concrete values (properties, durations, easings,
  stagger cap, reduced-motion fallback).
- **Verification**: how to prove it (reduced-motion emulation, rapid toggle,
  Performance panel, Playwright screenshot/video).
- **Owner handoff**: which changes should go to an implementer vs a frontend
  designer; note test updates needed.

## Evidence and reporting

- Report observed code facts with file:line; separate evidence from inference.
- Do not claim runtime jank or improvement without measurement; list what should
  be measured.
- Keep recommendations scoped and minimal; do not propose a motion rewrite or new
  dependency unless clearly justified.
- Output sections: Scope, Inventory summary, Remove, Add/fix opportunities,
  Prioritized plan, Verification plan, Open questions.

## Checklist

- [ ] Motion inventory complete with file references
- [ ] Removal candidates categorized (decorative/high-frequency/keyboard)
- [ ] High-value opportunities conservative and specific
- [ ] Each item has concrete proposed values and reduced-motion fallback
- [ ] Layout/property/perf/accessibility risks flagged
- [ ] Priorities, effort, and handoff owners assigned
- [ ] Read-only: no source files modified
