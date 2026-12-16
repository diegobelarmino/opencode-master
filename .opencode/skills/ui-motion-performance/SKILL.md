---
name: ui-motion-performance
description: Keep animations inside the 60fps frame budget using compositor properties, layout-animation avoidance, will-change discipline, CSS vs WAAPI vs JS tradeoffs, DevTools measurement, jank diagnosis, and low-end device testing.
---

# UI Motion Performance

Use this skill when choosing how to implement motion, when an animation feels
choppy, or when reviewing motion code for smoothness on real devices.

## The 60fps frame budget

- At 60Hz the browser has roughly 16.7ms per frame. After style, layout, paint,
  compositing, and browser work, aim for well under that per frame.
- On 120Hz displays the budget is ~8.3ms, so expensive work shows up even sooner.
- The most reliable way to hit budget is to animate properties the compositor
  can handle without re-running layout or paint each frame.
- Don't rely on a fast developer laptop. Test low-end mobile hardware or
  throttled CPU/network in emulation.

## Prefer compositor-friendly properties

- Animate `transform` (translate, scale, rotate) and `opacity`. These can be
  composited independently, often off the main thread.
- Avoid animating layout-triggering properties: `width`, `height`, `top`,
  `left`, `right`, `bottom`, `margin`, `padding`, `font-size`, `line-height`,
  `border-width`, and `flex`/`grid` sizing. Each frame can force reflow.
- Avoid paint-heavy properties under animation where possible: `box-shadow`,
  `filter` (especially large blur), `background-position`, large `border-radius`
  masks, and full-element gradients. If a shadow or blur must animate, keep the
  animated layer small or pre-render the visual and animate transform/opacity.
- Don't animate `clip-path` with complex paths every frame; prefer a transform
  or a simple mask if performance matters.
- Animate an element's transform rather than moving a layout box.

## Layout animation alternatives

- To simulate height expansion, consider clipping with `overflow: hidden` plus
  transform on inner content, grid-row tricks where cheap, or layout-animation
  utilities that use transforms under the hood. Measure before accepting.
- To move items, use translate transforms and FLIP (First, Last, Invert, Play)
  rather than animating `top`/`left` or margins.
- To reveal a panel, translate the panel and let a wrapper clip it; avoid
  animating the wrapper's dimensions frame by frame.

## `will-change` discipline

- Use `will-change: transform` or `will-change: opacity` only as a targeted hint
  on elements about to animate, ideally added before the animation and removed
  after (or via a class that applies only during the interaction).
- Do not sprinkle `will-change` on every animated element or leave it permanently
  on large lists; each promoted layer consumes GPU memory and can worsen
  performance or blur text.
- Prefer letting the browser decide for simple transitions. Never use
  `will-change` as a substitute for fixing layout-thrashing properties.
- Watch for unintended layer creation (e.g., `translateZ(0)` hacks, excessive
  `filter`, `opacity` on huge containers).

## Tool choices and threading

- **CSS transitions/keyframes**: compiled by the browser, smooth for transform
  and opacity. Best default for UI state.
- **Web Animations API (WAAPI)**: supports composite transform/opacity
  animations with a JS-friendly control surface and good performance when
  animating compositor properties. Prefer it for programmatic sequencing/control
  that doesn't require a full JS engine.
- **JS-driven animation** (requestAnimationFrame or a motion library):
  - Keep per-frame work minimal; avoid reading layout (`offsetWidth`,
    `getBoundingClientRect`) and writing styles in the same frame loop.
  - Batch reads and writes; use transforms rather than style geometry.
  - Prefer libraries that support compositor/native-driven transforms; for
    React Native/Expo, keep animations on the UI thread with the platform's
    animation APIs.
- Off-main-thread notes: compositor-driven transform/opacity animations can keep
  moving while the main thread is busy, but JS-coordinated animations and
  layout-dependent measurements will stutter under main-thread work. Avoid
  scroll handlers driving JS animation; prefer CSS/scroll-driven where supported.

## Loading and continuous animations

- For looping spinners and progress, prefer transform/opacity keyframes over
  changing SVG geometry or `stroke-dashoffset` on huge paths.
- Use `prefers-reduced-motion` to suppress movement, not just slow it down.
- Pause or avoid animations in background/hidden tabs where feasible, and clean
  up animation loops on unmount.

## Measuring and diagnosing jank

1. Open DevTools Performance panel, record while performing the interaction.
2. Inspect the frame lane for long frames (red/yellow bars) and dropped frames.
3. Check the Summary/Main thread for:
   - Recalculate Style / Layout entries during the animation (layout thrash).
   - Paint / Layerize work each frame.
   - Long scripting tasks blocking frames.
4. Use the Rendering panel:
   - **Paint flashing** to see repaint areas during motion.
   - **Layer borders** to inspect unexpected layer promotion.
   - **Frame Rendering Stats / FPS meter** where available.
5. If jank appears only on mobile, throttle CPU (e.g., 4×–6× slowdown) and test on
   a physical low-end device or emulator.
6. Compare before/after and confirm dropped frames and long tasks are reduced.

## Jank diagnosis checklist

- [ ] Are only transform/opacity being animated?
- [ ] Any layout properties or `transition: all` sneaking in?
- [ ] Any layout reads/writes in the same animation frame?
- [ ] Is a heavy shadow/filter/blur/background animating?
- [ ] Excessive or permanent `will-change`/layers?
- [ ] Large lists re-rendering or re-laying out during stagger?
- [ ] JS animation loop doing more than updating transforms?
- [ ] Scroll-driven animation using a non-passive scroll handler?
- [ ] Unnecessary work continuing offscreen or after unmount?
- [ ] Verified with Performance panel and on throttled/low-end hardware?

## Review guidance

- Flag any animation of width/height/top/left/margins or `transition: all`.
- Flag permanent `will-change` on large containers or list items.
- Ask for measurement evidence (Performance trace or FPS observation) when
  motion is heavy, gesture-driven, or reported as janky.
- Prefer simplified motion over complex effects that can't hold frame budget.
