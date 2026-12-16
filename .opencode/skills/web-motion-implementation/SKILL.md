---
name: web-motion-implementation
description: Practical implementation recipes for web motion using CSS transitions and keyframes, the Web Animations API, and motion libraries, covering composite properties, enter and exit patterns, layout continuity, stagger, interruption, reduced motion, tokens, and Playwright verification.
---

# Web Motion Implementation

Use this skill after motion purpose, properties, and timing are decided with `ui-motion-design`. It focuses on how to build motion cleanly, keep it interruptible, and prove it works in a browser.

## Ground rules

- Animate `transform` and `opacity` first. Avoid animating `width`, `height`, `top`, `left`, `margin`, `padding`, `box-shadow`, or `transition: all`.
- Make the final state the default CSS state. Motion enhances the transition and never gates content visibility.
- Honor `prefers-reduced-motion` in both CSS and JavaScript.
- Keep motion short and quiet: feedback ~120–220ms, enters ~180–320ms, exits roughly 20–30% shorter. Reuse tokens instead of magic values.
- Never block pointer events, typing, or navigation during exit animations. Remove or hide content immediately once the user has moved on.

## Choosing the implementation tool

| Need | Prefer | Notes |
| --- | --- | --- |
| Hover, focus, pressed, open/closed | CSS transition | Interruptible; cheapest to maintain |
| One-shot entrance or attention cue | CSS `@keyframes` | Stage with `animation-delay`; keep fill modes intentional |
| Dynamic values or runtime sequencing | Web Animations API | Returns an `Animation` handle for pause/reverse/`finished` |
| Layout/shared-element continuity | Existing motion library or FLIP | Only if the project already ships a library |
| Drag, swipe, sheet | Pointer events or project gesture engine | Drive transforms from pointer delta; no layout props |
| Spring physics | CSS `linear()` easing or library spring | Match project conventions; test low-end devices |

## CSS transitions for state changes

```css
:root { --motion-fast: 140ms; --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1); }
.popover {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
  transition: opacity var(--motion-fast) var(--ease-out), transform var(--motion-fast) var(--ease-out);
}
.popover[data-open="true"] { opacity: 1; transform: none; }
```

- Transition only properties that actually change for that state.
- Do not put `transition` on the base element for one-shot page-load effects; it replays on unrelated state updates.
- Use `@starting-style` only when the browser baseline supports it and verify the no-support fallback.

## Keyframe entrances and staged sequences

```css
@keyframes fade-rise {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
.card-enter { animation: fade-rise 240ms var(--ease-out) both; animation-delay: calc(var(--index, 0) * 40ms); }
```

- Keep total delays under roughly 300ms; long cascades feel slow and block reading.
- Avoid `animation-fill-mode: forwards` unless retaining the end state is required; it can trap later transforms.
- Under reduced motion, replace movement keyframes with a short fade or `animation: none`.

## Web Animations API

```js
const animation = element.animate(
  [
    { opacity: 0, transform: "translateY(8px)" },
    { opacity: 1, transform: "translateY(0)" },
  ],
  { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "both" },
)
await animation.finished
```

- Keep the returned handle to cancel, reverse, or finish early when state changes.
- Set final styles before starting so a cancelled animation never leaves the element stuck mid-flight.
- Wrap `finished` in `try/catch`; `AbortError` is expected when cancelled.

## Enter, exit, and interruption

- Mount: render the element in its final accessible state, then apply an enter class or WAAPI animation. Do not wait on timers to show required content.
- Unmount: keep the node for the exit duration only, listen for `transitionend`/`animation.finished` with a timeout fallback, then remove it. If a new open event happens during exit, cancel the exit and reverse from the current visual state.
- Prefer CSS transitions for interruptible open/close; `@keyframes` restart from zero and jump when interrupted.
- Avoid locking scroll or disabling buttons for decorative motion.

## Layout and shared-element continuity

- Small reflows: animate `transform` on the moving element or use a project layout library's shared layout primitive.
- FLIP: measure first rect, apply final layout, compute inverse transform, animate to identity, and clear inline styles on completion.
- Do not animate `height: auto` directly. Use measured pixel heights with `transform`, supported/tested CSS grid row interpolation, or keep the panel mounted and animate opacity/transform.
- Shared elements need stable identity keys and should be simplified under reduced motion.

## Stagger and sequences

- Stagger only groups perceived as one unit (list rows, menu items). Cap total duration and avoid staggering offscreen content.
- Prefer CSS custom-property delays from index over JavaScript timers.
- Reverse exit order only when it communicates spatial relationship; otherwise exit together faster than the enter.

## Reduced motion and preferences

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

```js
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
if (!reducedMotion.matches) {
  // run optional WAAPI or scroll-linked motion
}
reducedMotion.addEventListener("change", () => {
  // stop or simplify active motion when the preference changes
})
```

- The global CSS reset is a safety net, not a substitute for intentional reduced-motion variants: use short opacity fades where motion carries meaning.
- Disable parallax, large transforms, and auto-playing loops under reduced motion.

## Playwright verification

- Capture before, mid-animation if useful, and after states; assert final computed `transform` and `opacity`.
- Emulate reduced motion with `page.emulateMedia({ reducedMotion: "reduce" })` and confirm no large movement or long delay remains.
- Test rapid open/close/open clicks to confirm no stuck invisible overlays, no blocked clicks, and no console errors.
- Check exit cleanup: after closing, the element is removed or hidden from the accessibility tree and focus returns appropriately.
- Record performance traces when animations drop frames or cause layout shift.

## Checklist

- [ ] Motion has a stated purpose and uses composite properties
- [ ] Durations/easings come from tokens and stay short
- [ ] Open/close is interruptible and does not trap focus or clicks
- [ ] Final state works with JavaScript animation disabled
- [ ] Reduced motion handled in CSS and JS and verified in Playwright
- [ ] Rapid state changes leave no stuck nodes, overlays, or listeners
- [ ] Animation causes no layout shift and never blocks input
- [ ] No `transition: all`, magic durations, or motion on every element
