---
name: ui-motion-design
description: Decision framework for interface motion: whether to animate at all, purpose, property selection, duration and easing guidance, enter/exit asymmetry, interruptibility, reduced-motion behavior, and common anti-patterns.
---

# UI Motion Design

Use this skill whenever adding, changing, or evaluating animation in a web or app
interface. Decide whether motion belongs before choosing how it looks.

## 1. Should it animate at all?

Answer honestly. Motion earns its place when it does at least one of these:

- **Feedback**: confirms a user action (press, toggle, success, error).
- **Continuity**: helps the eye connect an element before and after a change.
- **Status**: communicates ongoing work or a loading transition.
- **Spatial relationship**: explains where a panel, menu, or item came from or
  went.

If motion is only decorative, slow, or repeated on high-frequency interactions
(typing, hover on lists, keyboard-driven actions), leave it static or remove it.
Default controls should feel instant.

## 2. Name the purpose and placement

- **Feedback**: short, local to the control, completes fast.
- **Enter/exit**: a surface or element appears or disappears; tie the origin to
  the trigger edge.
- **State change**: selected, expanded, toggled, switched views.
- **Choreography**: several elements move as a group (use the choreography skill).
- **Gesture response**: direct manipulation follows the pointer (use the gestures
  skill).

If you cannot name the purpose in one sentence, you probably do not need motion.

## 3. Choose properties deliberately

- Animate compositor-friendly properties: `transform` and `opacity`. These skip
  layout and paint work and stay smooth on modest hardware.
- Avoid animating layout properties: `width`, `height`, `top`, `left`, `right`,
  `bottom`, `margin`, `padding`, and `flex`/`grid` geometry. They cause reflow
  and jank.
- Avoid `transition: all`. List exact properties so unrelated styles do not
  animate by accident.
- Animate `scale` via `transform` rather than changing element dimensions or
  font size.
- If height must appear to change (accordion, expandable row), animate a
  transform-based clip/translate approach or use grid-row transitions carefully
  and measure cost.

## 4. Choose the tool

- **CSS transitions**: default for interruptible state toggles, hover/press
  feedback, color/opacity/transform changes. They naturally retarget when state
  flips mid-flight.
- **CSS keyframes**: one-shot or staged entrances, looping status indicators,
  and effects that need intermediate steps. Keyframes are harder to interrupt
  cleanly, so avoid them for rapidly toggled state.
- **Web Animations API (WAAPI)**: programmatic control (pause, reverse, seek,
  cancel, compose) where CSS is awkward, still off-main-thread for composite
  properties.
- **JS animation engines / springs**: physical interactions, drag release,
  layout continuity, and shared-element transitions. Use only if the project
  already depends on the library; do not add a dependency just for a simple fade.
- **React Native / Expo**: use the platform's animation primitives and keep
  gestures on the UI thread where available; prefer native-driven transforms.

## 5. Duration and easing

- Quick UI feedback (hover, press, toggle): roughly 120–200ms.
- Small enter/exit (popover, tooltip, toast): roughly 160–240ms.
- Medium surfaces (drawer, dialog): roughly 220–320ms.
- Larger or spatial transitions can run longer, but err on the fast side; users
  perceive sluggish UI quickly.
- Entrances can be slightly longer and more expressive than exits. Exits should
  be quicker, quieter, and get out of the way.
- Easing:
  - Use ease-out for entering elements (fast start, gentle settle).
  - Use ease-in for exiting elements (gentle start, fast finish).
  - Use ease-in-out or standard curves for on-screen movement between states.
  - Use springs for physical, gesture-driven, or interruptible motion. Tune
    stiffness and damping for a quick settle with little or no overshoot in UI.
  - Avoid linear easing for spatial movement except for continuous loops or
    marquees.
- Define shared duration and easing tokens rather than scattering magic numbers.

## 6. Enter and exit asymmetry

- Exits should generally be faster and simpler than enters. Don't replay a
  dramatic entrance in reverse.
- On exit, fade and move slightly in the direction of origin; avoid long slides
  that keep the user waiting after they dismissed something.
- Keep enter and exit origins consistent so an element leaves where it came from.

## 7. Interruptibility

- Motion must never block clicks, typing, or navigation. Avoid pointer-events
  traps during transitions.
- Prefer transitions or retargetable animations over fixed keyframes for toggled
  state. If a user reverses a state mid-animation, the new state should smoothly
  take over from the current visual value.
- For overlays, the user should be able to close immediately while opening.
- Do not queue motion that delays the next interaction.

## 8. Reduced motion

- Honor `prefers-reduced-motion: reduce`. Remove movement, parallax, scale, and
  large translate effects; keep only brief opacity changes or instant state.
- Never gate essential content behind an animation completing.
- Test with OS/browser reduced-motion emulation.
- Consider users who are motion-sensitive even when the media query is not set:
  avoid large vestibular-triggering movements by default.

## 9. Common anti-patterns

| Anti-pattern | Better approach |
| --- | --- |
| Animating everything on mount | Motion only where it adds clarity or continuity |
| Delays on keyboard-triggered actions | Instant response for keyboard and repeat actions |
| Slow exiting dialogs and menus | Fast, quiet exit; release the user immediately |
| Animating width/height/top/left | Transform/opacity, or a clip/translate approach |
| `transition: all` | Explicit property list |
| Spring with heavy bounce in UI | Critically or near-critically damped settle |
| Blocking clicks while animating | Keep controls interactive and interruptible |
| Decorative loops distracting from content | Remove or limit to status indicators |
| Ignoring reduced motion | Bulletproof media-query handling |
| Hardcoded one-off timings everywhere | Shared duration/easing tokens |

## 10. Decision checklist

- [ ] Purpose named in one sentence; not on high-frequency or keyboard paths
- [ ] Only transform/opacity animated; no layout properties
- [ ] Tool matches the job; CSS transition favored for toggles
- [ ] Duration matches distance/size; easing fits enter/exit/movement
- [ ] Exit faster/simpler than enter; interruptible and non-blocking
- [ ] Reduced-motion behavior defined and verified; tokens reused
