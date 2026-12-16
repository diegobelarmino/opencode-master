---
name: ui-gestures-and-mobile
description: Pointer and touch interaction craft for drag, swipe, sheets, snap points, 1:1 tracking, velocity and momentum, rubber-band bounds, interrupt and handoff, pointer capture, drag-to-reorder, pull-to-refresh, plus mobile-native concerns like safe areas, dynamic viewport, tap feedback, zoom, and real-device testing.
---

# UI Gestures and Mobile Craft

Use this skill for direct-manipulation interactions (drag, swipe, sheets, snap
points, reorder, pull-to-refresh, hold-to-confirm) and for making web UI feel
native and reliable on phones and tablets.

## Gesture fundamentals

### 1:1 tracking and pointer handling

- While dragging, the element follows the pointer/finger with no visible lag.
  Update transform directly from pointer position; avoid per-frame React state
  updates that cause re-render jank—write transforms in a ref or animation frame.
- Account for grab offset so the element does not jump to the pointer on drag.
- Use `touch-action: none` (or minimal appropriate value like `pan-y` for
  horizontal-only drags) on the gesture surface so the browser does not hijack
  the gesture or scroll accidentally.
- Set `user-select: none` during drag and restore after; suppress image drag and
  context-menu surprises where appropriate.
- Prefer Pointer Events (`pointerdown`, `pointermove`, `pointerup`,
  `pointercancel`) with `setPointerCapture` so dragging continues outside the
  element bounds and release is reliable.
- Ignore secondary mouse buttons, handle multi-touch deliberately (track only the
  primary pointer unless pinch is implemented), and cancel on `pointercancel` or
  window blur.
- Don't block native scrolling unless the gesture owns that axis.

### Velocity, momentum, and snap points

- On release, derive velocity from recent pointer samples with time deltas, not
  just the last two points.
- Choose between snapping to a nearby snap point and flinging based on velocity
  and distance thresholds. Define clear snap stops (closed, half, full) and settle
  quickly with a spring-like ease.
- Momentum/decay motion should match platform feel; avoid long drifting tails for
  drawers and sheets.
- Preserve release direction; do not animate backward unless snapping.

### Rubber-band bounds

- When dragging past the min/max boundary, apply resistance that increases with
  over-drag distance (diminishing progress) rather than a hard clamp or 1:1
  overscroll.
- Spring back into bounds promptly on release.
- Make bounds predictable: a sheet cannot be dragged above full height or below
  its minimum; a dismissible card cannot be flung off-screen accidentally while
  trying to scroll.

### Interrupt, cancel, and handoff

- Sheets and drawers must be interruptible: dragging mid-open grabs the element;
  tapping close or pressing Escape reverses from the current position, not zero.
- Hand off cleanly between drag and spring settle, starting from released
  velocity/position.
- Cancel gestures on a second pointer, Escape, or route change, and clean up
  listeners.
- For swipe-to-dismiss, define threshold and velocity; snap back smoothly below
  threshold. Provide a non-gesture dismiss affordance (button/Escape) for
  accessibility and keyboard users.

### Drag-to-reorder

- Start drag after a small movement threshold or dedicated handle so taps/clicks
  still work; announce/support keyboard alternatives (move up/down controls) and
  accessible live feedback.
- Lift the dragged item visually (subtle scale/shadow), keep it under the
  pointer, and animate siblings shifting with transforms—not layout thrash.
- Auto-scroll only near edges with controlled speed.
- On drop, commit order without a long settle animation; restore original order
  on cancelled drags.

### Pull-to-refresh

- Activate only at the top of a scroll container when pulling down; do not fight
  native browser refresh unless intentionally implemented.
- Show a progressive indicator tied to pull distance with a threshold, then a
  clear refreshing state; resist overscroll past threshold.
- Release below threshold returns quietly; above threshold triggers refresh and
  keeps the indicator until completion/error, with retry on failure.

### Hold-to-confirm

- Use a visible progress indicator tied to elapsed hold time and allow cancel by
  moving away or releasing early.
- Provide a keyboard/accessible alternative for critical actions (confirmation
  dialog or checkbox).
- Avoid accidental triggers on scroll; require deliberate press and clear label.

## Mobile-native web concerns

- **Safe areas and dynamic viewport**: respect notches/home indicators with
  `env(safe-area-inset-*)` padding for fixed headers, footers, and bottom sheets;
  use `viewport-fit=cover` where appropriate. Avoid relying solely on `100vh`;
  use `dvh`/`svh` or a JS fallback so browser chrome does not cut off fixed
  actions. Keep primary actions reachable above the software keyboard.
- **Touch feedback, hover, and tap highlights**: do not rely on hover for
  essential affordances—use `@media (hover: hover)` for hover-only effects and
  clear active/pressed styling. Control tap highlight intentionally; use
  `touch-action: manipulation` on tappable controls where suitable. Ensure touch
  targets are adequate (~44×44px) with spacing, and prevent accidental text
  selection on buttons during rapid taps.
- **Inputs and zoom**: use font sizes of at least 16px for mobile text inputs to
  avoid automatic focus zoom, and set correct `inputmode`, `autocomplete`,
  `enterkeyhint`, and `type`. Handle virtual keyboard resize/scroll so focused
  inputs and errors remain visible. Validate inline without layout jumps.
- **Scrolling and momentum**: let native momentum scrolling work; avoid hijacking
  wheel/touchmove globally. Use `overscroll-behavior` intentionally to prevent
  scroll chaining behind sheets/chat panes. Keep sticky elements minimal and test
  with expanding/collapsing toolbars; avoid janky scroll listeners (use passive
  or observers).
- **Performance**: favor transform/opacity animations and CSS animations; test
  on low-end devices. Defer heavy JS/rendering during gestures; avoid re-rendering
  large lists on every pointer move. Lazy-load media, reserve dimensions to
  prevent scroll jumps, and check GPU-heavy effects like large blurs.

## Testing and verification

- Test on a real phone where possible; at minimum use touch-enabled device
  emulation and check iOS Safari and Android Chrome differences.
- Verify gestures (1:1 tracking, slow drag past bounds, fast fling, cancel
  mid-gesture, second pointer, Escape/keyboard) and mobile layout (safe areas,
  landscape, software keyboard, narrow/wide screens, long text, no overflow).
- Verify reduced motion replaces motion with instant/minimal state. Use
  Playwright touch emulation where available plus manual device feel checks.
- Never claim gesture feel or performance from desktop mouse tests alone.

## Checklist

- [ ] 1:1 tracking, grab offset, pointer capture; deliberate touch-action; native scroll kept
- [ ] Velocity settle/snap, rubber-band bounds; interruptible, cancel/Escape/cleanup handled
- [ ] Keyboard/accessible alternative for gestures; drag-to-reorder stable keys, transform-based, controlled auto-scroll
- [ ] Pull-to-refresh progressive/cancellable; hold-to-confirm accessible
- [ ] Safe areas, dynamic viewport, keyboard visibility, input zoom handled
- [ ] Tap feedback intentional; hover optional; touch targets adequate
- [ ] Reduced motion and low-end device performance verified
