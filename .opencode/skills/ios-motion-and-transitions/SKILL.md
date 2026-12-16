---
name: ios-motion-and-transitions
description: iOS motion and transition implementation guidance for SwiftUI and UIKit covering withAnimation, springs, phases, keyframes, transitions, matched geometry, UIKit animators and custom transitions, interruptibility, sheets and navigation, gesture handoff, haptic timing, Reduce Motion, GPU performance, and simulator or device testing.
---

# iOS Motion and Transitions

Use this skill after deciding motion purpose and properties. It covers how to implement iOS motion with SwiftUI and UIKit that feels natural, stays interruptible, respects accessibility settings, and remains smooth on device.

## Principles

- Motion should clarify hierarchy, spatial continuity, state change, or direct manipulation. Remove purely decorative or repeated motion.
- Prefer short, physics-based motion that follows the user's gesture velocity.
- Motion must not block interaction or delay navigation. If the user acts again, retarget from the current presentation state instead of restarting from zero.
- Use one consistent curve/spring family across the app; define shared animation tokens centrally.
- Always support Reduce Motion. Reduce Motion is common and applies to system and app transitions.

## SwiftUI: state-driven animation

- Attach animation to the value that changes with `.animation(_:value:)` or wrap the state mutation in `withAnimation` — avoid deprecated broad `.animation(_:)` without a value where available.
- Keep animations scoped to the smallest view possible; animating a large container can trigger expensive layout and rendering.
- Common primitives:
  - `.animation(.snappy(duration: 0.24), value: isExpanded)`
  - `.spring(response: 0.32, dampingFraction: 0.86)` or newer spring presets when targeting compatible OS versions
  - `.transition(.opacity.combined(with: .scale(scale: 0.96)))`
  - `.contentTransition(.numericText())` for changing numbers
  - `.symbolEffect` for SF Symbol state changes when supported
- Prefer transform/opacity effects (`scaleEffect`, `offset`, `opacity`, `rotationEffect`) over animating frame dimensions directly. For size changes, use layout that can animate cleanly, or matched geometry.
- Use `.phaseAnimator` for repeatable multi-step cues and `.keyframeAnimator` for precise multi-track animations (supported on modern iOS versions; guard availability when deployment target requires it).

```swift
struct ExpandableCard: View {
    @State private var isExpanded = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Details").font(.headline)
            if isExpanded {
                Text("Additional content")
                    .transition(reduceMotion ? .opacity : .move(edge: .top).combined(with: .opacity))
            }
            Button(isExpanded ? "Hide" : "Show") {
                withAnimation(reduceMotion ? nil : .snappy(duration: 0.24)) {
                    isExpanded.toggle()
                }
            }
        }
    }
}
```

- Use stable `id`/identity for conditional views; changing identity mid-animation resets transitions.
- For lists and updates, use `List`/`ForEach` with stable identifiers and avoid animating excessive simultaneous row changes. `withAnimation` around model changes can animate insertion/removal; test under rapid updates.
- Numbers and labels: use `.contentTransition` sparingly and make sure text width changes don't cause layout jumps.

## Matched geometry and shared elements

- Use `matchedGeometryEffect` (or `NavigationTransition.zoom` on newer iOS versions when appropriate) for clear shared-element transitions such as thumbnail-to-detail cards.
- Keep source and destination geometry simple and stable; avoid mismatched clipping, dynamic content, or multiple simultaneous matched elements without care.
- Make sure the transition doesn't hide mismatched content; when data differs between views, fade or crossfade key text.
- For lists with many items, matched transitions can be expensive and fragile; prefer standard navigation zoom or simple opacity transitions unless the shared transition adds clear value.
- Test cancellation: tapping another item mid-transition should end in a consistent final state with correct destination content.

## Navigation, sheets, and modal transitions

- Prefer standard `NavigationStack` push/pop transitions and system sheet presentation; they provide consistent gestures, accessibility, and interruptibility.
- Customize sheet detents and presentation backgrounds for layout, not for elaborate entrance animations.
- If implementing custom transitions (`navigationTransition` on newer iOS or UIKit custom animator), handle interactive dismissal, cancellation, layout changes/rotation, and Reduce Motion fallback.
- Don't stack long custom transitions on top of system transitions; double motion feels slow and can cause visual glitches.

## UIKit animation guidance

- Prefer `UIViewPropertyAnimator` for interruptible animations: it exposes `pause()`, `continueAnimation(withTimingParameters:durationFactor:)`, and `fractionComplete`, enabling gesture scrubbing and retargeting.
- Prefer physics-based timing or spring parameters for sheets/gesture-driven transitions; add velocity from the gesture via `addVelocity(to:)` where applicable.
- Use `UIView.animate` for simple one-shot property changes with short durations and minimal nesting. Avoid `UIView.animateKeyframes` cascades for routine UI.
- Animate transform, alpha, and layer corner radius cautiously; avoid animating Auto Layout constraints in loops or heavily complex hierarchies. If constraint animation is needed, batch updates with `layoutIfNeeded()` and keep animations short.
- For custom presentation controllers/transitions, conform to `UIViewControllerAnimatedTransitioning` and handle cancellation, `transitionCoordinator` completion, and interactive percent-driven updates.
- Layer animations (`CABasicAnimation`, `CAKeyframeAnimation`, `CASpringAnimation`) can be used for non-interactive effects; always update the model layer's final value or remove animations so the view doesn't snap back. Avoid animating expensive masks/shadows
  unless profiled.

## Gesture handoff and interruptibility

- Drive interactive motion from gesture state without hammering layout: update transforms/offsets based on translation and velocity, then on end use a spring to settle or dismiss.
- Handoff between dragging and settling must be continuous: start the settle animation from the current presentation value, not from zero.
- Allow cancellation and reversal mid-gesture and mid-settle; check for new touches during animation and redirect responsively.
- Use `gestureState`, `UIPanGestureRecognizer`, or SwiftUI gesture composition carefully; avoid conflicting scroll and drag gestures. Provide buttons or accessible actions for any important gesture-only capability.
- If a gesture drives a modal/sheet dismissal, preserve system-like threshold and velocity behavior or use the system sheet.

## Haptics timing

- Prepare feedback generators early and trigger them at meaningful events: selection change on picker/drag snap, impact on detent settle or drop, notification success/error on completed operations.
- Never fire haptics continuously during scrolling or repeated rapid animations; they become noise and may be suppressed by the system.
- Respect accessibility settings and user expectations; do not rely on haptics alone to communicate important state — pair with visual/auditory feedback.
- Keep haptics synchronized with the visual snap rather than the gesture start.

## Reduce Motion and accessibility

- Check `@Environment(\.accessibilityReduceMotion)` in SwiftUI or `UIAccessibility.isReduceMotionEnabled` in UIKit (observe changes).
- Under Reduce Motion:
  - Replace large slides, zooms, parallax, and springy transitions with short opacity fades or instant state changes.
  - Keep interactive gesture tracking but make settling immediate or minimal.
  - Disable auto-playing loops, animated backgrounds, and symbol effects that bounce or scale.
- Avoid flashing and rapid oscillations regardless of settings.
- Ensure VoiceOver focus and announcements aren't disrupted by animations; don't move focus repeatedly during decorative motion.
- Test with Reduce Motion enabled in Accessibility settings/simulator.

## Performance and GPU considerations

- Keep animated view hierarchies small. Animate transforms/opacity on layers that don't force full-container redraws.
- Avoid expensive blur/material shadows or large masks animating continuously; profile with Instruments (Core Animation, Time Profiler, SwiftUI instrument if available).
- Watch for excessive `drawingGroup()`/offscreen rendering; use only when profiling shows benefit. Avoid gradients/shadows clipped at large sizes moving every frame.
- Cancel long-running animations/timers when views disappear; don't keep animations driving state in the background.
- Avoid synchronous heavy work in animation completion handlers; update state minimally and let SwiftUI coalesce rendering.
- Test on the oldest supported device if possible, not only the newest simulator; simulator performance is not representative of GPU cost.

## Testing in simulator and on device

- Run the app with the project's scheme; verify animations with slow animations enabled in simulator (Debug > Slow Animations) to inspect timing and continuity.
- Toggle Reduce Motion in simulator settings or via accessibility environment overrides in previews/tests and verify fallbacks.
- Exercise interruption paths: tap repeatedly, swipe back mid-transition, rotate or resize during animation, background/foreground the app.
- Test sheets at all detents, navigation push/pop, tab switches, and list updates with real-sized content.
- For UI tests, avoid asserting brittle exact animation frames; assert final state, accessibility labels, and absence of stuck overlays after transitions.
- Capture screen recordings or screenshots where useful and document simulator/ device and OS versions as evidence.

## Checklist

- [ ] Animation is purposeful and uses shared spring/curve tokens
- [ ] State-driven animations are scoped with `.animation(_:value:)`/`withAnimation`
- [ ] Transitions handle interrupt/rapid state changes without glitches
- [ ] Shared-element or matched geometry transitions have stable identity and correct final content
- [ ] Standard navigation/sheet transitions preferred; custom ones handle cancellation and rotation
- [ ] Interactive gestures settle continuously using current presentation state and offer accessible alternatives
- [ ] Haptics fire at meaningful, synchronized moments and not in loops
- [ ] Reduce Motion fallback implemented and verified in simulator/device
- [ ] Performance profiled; no heavy continuous effects or leaked animations
- [ ] Simulator/device test scenarios and results recorded as evidence

