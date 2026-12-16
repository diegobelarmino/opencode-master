---
name: ui-motion-review
description: Strict motion code review with a BLOCK or APPROVE verdict covering easing, duration, properties, interruption, reduced motion, keyboard and focus behavior, exit paths, performance red flags, design-token consistency, and evidence expectations.
---

# UI Motion Review

Use this skill to review animation and motion code with a high craft bar. Be
strict, specific, and evidence-based. Produce a clear verdict: **BLOCK** when
there is a real usability, accessibility, or performance defect; **APPROVE** only
when the motion is purposeful, smooth, interruptible, and reduced-motion safe.

## What to inspect

Read the actual diff and surrounding code plus design tokens and interaction
handlers: CSS transitions/keyframes, inline styles, component animation props,
gesture handlers, layout animation utilities, and tests/screenshots.

## Review checks

### 1. Purpose and necessity

- Can each animation's purpose be named (feedback, continuity, status, spatial
  relationship)?
- Is motion applied to high-frequency or keyboard-triggered actions where it
  adds delay or noise? Keyboard actions should respond immediately.
- Are decorative/loop animations justified or should they be removed?

### 2. Properties

- Only compositor-friendly properties (`transform`, `opacity`) animated?
- Any `width`, `height`, `top`, `left`, `right`, `bottom`, `margin`, `padding`,
  font metrics, or layout geometry animated? **BLOCK** unless a documented,
  measured exception exists.
- Any `transition: all`? Flag and require explicit properties.
- Any heavy `box-shadow`/`filter`/blur or large-area paint animation without
  performance evidence?

### 3. Easing and duration

- Entering motion uses ease-out; exiting uses ease-in or faster exit curve;
  movement between states uses an appropriate in-out/standard curve.
- Springs are near-critically damped in UI; no excessive bounce.
- Durations are in sensible ranges (feedback ~120–200ms, small enter/exit
  ~160–240ms, medium surfaces ~220–320ms); no sluggish multi-second UI motion.
- Values reuse shared duration/easing tokens where the project defines them.

### 4. Enter and exit paths

- Exits are faster/quieter than enters and release the UI promptly.
- Enter and exit origins are consistent with the trigger/placement.
- Elements are removed from the DOM/layout after exit without lingering or
  blocking; no orphan overlay or stuck pointer-events.
- Content is not hidden or inaccessible if an entrance fails or is interrupted.

### 5. Interruptibility and state changes

- Rapidly toggling state reverses smoothly from the current value instead of
  jumping, restarting from zero, or stacking.
- Opening surfaces can be dismissed immediately while opening.
- Controls remain clickable and focusable during transitions; no pointer-events
  traps.
- Rapid clicks, Escape/back, and route changes cancel or clean up animations,
  timers, and listeners.
- Prefer interruptible transitions over rigid keyframes for toggled state.

### 6. Reduced motion

- `prefers-reduced-motion: reduce` is honored (CSS media query and/or JS check).
- Movement, scale, parallax, and large translation are removed; brief opacity or
  instant state remains.
- Essential content and status are still communicated without animation.
- No animation-gated content or logic that depends on an animation completing.

### 7. Focus, keyboard, and accessibility

- Keyboard-triggered interactions are instant or appropriately minimal.
- Focus management and restoration happen without waiting on animation, or with
  focus made visible immediately.
- Motion does not move focus targets erratically or trap focus during transition.
- Status communicated by motion/skeleton is also available to screen readers.

### 8. Performance red flags

- Layout-triggering properties or paint-heavy animation present.
- `will-change` permanently set on large containers/lists or over-applied.
- Layout reads and style writes in the same JS animation frame.
- Heavy JS per-frame work or unbounded animation loops; cleanup on unmount.
- Missing measurement evidence for gesture-driven/heavy motion or when the change
  is claimed to fix jank.
- Ask for Performance panel evidence (trace/screenshots/observed frames) when
  relevant; do not accept "should be fine" for complex animation.

### 9. Consistency and tokens

- Motion uses shared design tokens/utilities; no duplicate magic numbers for the
  same role.
- Same interaction type uses consistent direction, easing, and duration across
  the app.
- Origin/anchoring follows trigger placement for overlays and popovers.
- Stagger is tiny, capped, visible-only, and disabled under reduced motion.

### 10. Evidence expectations

- Tests/QA cover reduced-motion path, interruption (toggle rapidly), and exit
  behavior where practical.
- Screenshots/video or trace evidence accompanies nontrivial visual motion.
- Reviewer must have run or observed the checks cited; never approve solely on
  the author's description.
- Existing assertions are not weakened to make animation code pass.

## Verdict format

- **BLOCK**: list each blocking finding with file/line, why it violates a check,
  and the concrete fix. Blocking examples: layout-property animation, missing
  reduced-motion handling, non-interruptible blocking motion, missing exit
  cleanup, keyboard-triggered delay, unmeasured major jank.
- **APPROVE WITH NITS**: non-blocking polish suggestions, token reuse, clarity.
- **APPROVE**: all checks pass with evidence. State the evidence reviewed.

## Review checklist

- [ ] Purpose clear; high-frequency/keyboard paths instant
- [ ] Only transform/opacity; no layout properties or `transition: all`
- [ ] Easing/duration sensible and tokenized
- [ ] Exit fast, origin consistent, cleanup correct
- [ ] Interruptible; rapid toggle/close tested
- [ ] Reduced motion handled and verified
- [ ] Focus/keyboard unaffected or improved
- [ ] Performance red flags absent or evidenced
- [ ] Consistency across interactions
- [ ] Evidence observed and reported
