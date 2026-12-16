---
name: ui-motion-choreography
description: Coordinate multiple animated elements with lead and follow ordering, stagger budgets, overlap, morphing and state swaps, list add/remove/layout reflow, crossfades, spatial continuity, and avoiding mechanical over-engineered sequences.
---

# UI Motion Choreography

Use this skill when more than one element moves in response to a single action:
lists, grids, view swaps, hero entrances, dialogs with content, or state morphs.
The goal is that a group reads as one intentional motion, not a pile of separate
animations.

## Core principle

One event gets one lead. Pick the element the user's attention should land on,
make it the earliest and clearest mover, and let everything else support it.
If every element has its own entrance, the eye has nowhere to rest.

## Lead and follow ordering

- Identify the **lead**: the element representing the action or outcome (the
  clicked item, the new panel, the confirmation, the primary content).
- **Followers** start slightly after the lead and are quieter (smaller distance,
  lower opacity travel, shorter duration).
- Context containers (backdrops, panels, wrappers) usually settle first or
  overlap with the lead, while secondary details wait.
- Keep ordering tied to spatial or logical proximity: items near the lead or top
  of the reading order move earlier.

## Stagger budgets

- Stagger exists to suggest sequence, not to make users wait. Per-item delay is
  typically tiny: roughly 20–50ms for compact lists, up to ~60ms for rows/cards.
- Cap the **total stagger delay** for a group. For long lists, stop increasing
  delay after the first handful of visible items or cap total added delay
  around 150–250ms; otherwise the last items feel broken or slow.
- Always animate only items currently visible in the viewport; avoid staggering
  offscreen items.
- On exit or removal, use shorter/no stagger so dismissal feels immediate.
- Prefer CSS custom-property or index-based delays computed at render, and set
  delay to zero for reduced motion.

## Overlap

- Sequences feel mechanical when each element waits for the previous to finish.
  Overlap the tail of one motion with the start of the next so the group reads
  as continuous.
- Use shared easing and matched durations so overlapping elements move with a
  coherent rhythm.
- Avoid strictly linear "domino" timing where each item starts exactly when the
  previous ends.

## View swaps and crossfades

- For replacing one view/content block with another, a short crossfade plus a
  tiny directional shift sells continuity better than two separate slides.
- Keep the outgoing view from lingering; it should clear quickly while the
  incoming view settles.
- Maintain consistent direction: forward navigation enters from the leading
  edge and exits toward the trailing edge; back navigation reverses.
- Prevent both views from occupying layout space and causing jumps; use
  absolute positioning or a container that reserves size during the swap.
- Do not animate every child inside both views during a swap. Choreograph the
  container; let inner content appear settled.

## Morphing and state swaps

- When a component changes shape or role (button to input, card to detail,
  chip to sheet, tab indicator), animate the shared container between states so
  the user tracks one object rather than two unrelated elements.
- Animate transform, opacity, and clip/translate where feasible; avoid morphing
  via width/height/top/left whenever possible.
- If a true geometry morph is required, use a layout-animation or shared-element
  capability already present in the stack and verify it stays interruptible.
- Simplify content during the morph: crossfade or swap inner text/labels while
  the container moves, rather than animating every inner node.

## List add, remove, and layout reflow

- **Added item**: fade in and slide/scale up slightly from its insertion point;
  stagger only the first few items if adding many.
- **Removed item**: shrink/fade quickly out, then let siblings close the gap.
  Exits should be fast.
- **Layout reflow of surviving items**: animate position via transform-based
  layout animation. Avoid animating margins/heights directly. Use FLIP
  (First, Last, Invert, Play) if no layout animation library exists.
- When removing from a list, keep keys stable and clean up after the exit so
  layout close and animation don't fight each other.
- For drag/reorder, the dragged element follows the pointer directly and
  siblings shift smoothly; release settles without a long tail.

## Hero and page entrances

- A page entrance needs a clear lead (headline or key visual), then a short
  supporting layer (subcopy, action, secondary visual) with modest overlap.
- Keep entrances under roughly 400–600ms total from first to last element; page
  entrances should not block reading or interaction.
- Avoid animating long paragraphs line-by-line or every icon individually; it
  looks theatrical and slows perceived load.
- Reuse a small set of recurring entrance patterns across the product.

## Reveal-on-scroll and staged UI

- Prefer a single subtle fade/translate per section over per-child cascades.
- Trigger near the viewport edge with a little lead time; never hide content so
  far that users see blank space or can't access it.
- Respect reduced motion and make revealed content instantly visible without
  animation.

## Preserving spatial continuity

- An element leaving should travel toward where it logically goes, and an
  element entering should come from where it logically belongs.
- Keep origin consistent: an overlay anchored to a trigger should open from the
  trigger, not the center of the screen.
- During swaps, keep shared chrome (header, container edge, active indicator)
  stable so the user's mental map holds.
- Avoid repositioning elements without motion when the change would otherwise
  look like a jump cut, but keep such motion short.

## Avoiding mechanical or over-engineered sequences

- Resist animating everything that changes on a screen; choose what the eye
  needs to follow.
- Don't stack multiple effects on one element (e.g., slide + scale + rotate +
  blur) unless there's a strong design reason.
- Avoid synchronized identical delays that produce robotic waves; small natural
  overlap and consistent easing feel better than elaborate timing charts.
- If a choreography takes longer to "read" than the action it confirms, cut it.
- Document durations, stagger, and ordering in shared tokens/utilities rather
  than duplicating constants in components.

## Verification checklist

- [ ] One clear lead; supporters quieter and slightly later
- [ ] Stagger tiny, capped, visible-only, skipped for reduced motion
- [ ] Sequences overlap instead of chaining end-to-end
- [ ] View swaps consistent; no duplicate layout overlap
- [ ] List add/remove/reflow fast, stable keys, transform-based
- [ ] Shared chrome stable; sequence snappy, non-blocking; reduced-motion immediate; timing centralized
