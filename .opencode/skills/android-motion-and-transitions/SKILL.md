---
name: android-motion-and-transitions
description: Jetpack Compose motion and transitions guidance covering animateAsState variants, AnimatedContent, AnimatedVisibility, Crossfade, updateTransition, Animatable, springs, keyframes, shared element transitions, navigation transitions, predictive back notes, list item animation, gesture physics, reduced motion and duration scale, recomposition performance, and testing.
---

# Android Motion and Transitions

Use this skill to implement Android motion in Jetpack Compose (with brief Jamun/Views notes where useful). Start with a clear purpose, use Material motion patterns consistently, keep animations interruptible and performant, and always respect system
accessibility settings including animation duration scale.

## Principles

- Animate to explain change: state transitions, enter/exit, spatial continuity, direct gesture feedback, and progress. Remove decoration that doesn't guide the user.
- Prefer Material Motion schemes (emphasized, standard, decelerate/accelerate curves, shared axis, fade through, container transform) for common navigation and state patterns, using project tokens where defined.
- Use spring specs for interactive and spatial motion; tween specs with standard easing for simple fades/size changes where appropriate. Keep durations short (roughly 150–300ms for common UI feedback).
- Motion must remain interruptible and must not block input or delay revealing required content. Avoid long animations on every screen.
- Respect animation scale settings (`Settings.Global.ANIMATOR_DURATION_SCALE`, Accessibility "Remove animations"). Compose's `MotionDurationScale` in the coroutine context shrinks durations automatically for `animate*AsState`, `Animatable`, and transition
  APIs; keep using them rather than manual frame loops so this works.

## State-driven animation APIs

- `animateColorAsState`, `animateDpAsState`, `animateFloatAsState`, `animateIntAsState`, and `animateValueAsState` are the first choice for animating a property toward a target value; they retarget smoothly when the target changes mid-flight.
- `animateContentSize()` is convenient for expanding cards and container size changes, but it can be expensive in lists and combined with heavy children. Prefer it for small, contained components and verify performance.
- `AnimatedVisibility` handles enter/exit with `EnterTransition`/`ExitTransition` (`fadeIn`, `slideInVertically`, `expandVertically`, `shrinkHorizontally`, etc.). Combine fades with directionally appropriate slides and a size change only when content should
  reflow.
- `AnimatedContent` animates between different content states with `transitionSpec` and `SizeTransform`. Use it for swapping cards, counters, or wizard steps; give content stable keys and avoid animating full screens with heavy hierarchies.
- `Crossfade` is a simpler choice for content swaps where only opacity is needed.
- `updateTransition` coordinates multiple properties derived from one state (label, color, icon rotation, size) so they stay in sync. Use it instead of several independent `animate*AsState` calls that need one unified timing.
- Use `rememberInfiniteTransition` only for genuinely continuous indicators (shimmer/pulse), keep them subtle, and avoid them on large surfaces; disable or simplify under reduced-motion settings.

```kotlin
@Composable
fun ExpandableRow(expanded: Boolean, onToggle: () -> Unit) {
    val transition = updateTransition(targetState = expanded, label = "row")
    val chevronRotation by transition.animateFloat(
        transitionSpec = { spring(dampingRatio = 0.8f, stiffness = 500f) },
        label = "chevron",
    ) { if (it) 180f else 0f }

    Column {
        Row(
            Modifier
                .fillMaxWidth()
                .clickable(onClick = onToggle)
                .padding(16.dp),
        ) {
            Text("Details", Modifier.weight(1f))
            Icon(
                Icons.Default.ExpandMore,
                contentDescription = if (expanded) "Collapse" else "Expand",
                modifier = Modifier.rotate(chevronRotation),
            )
        }
        AnimatedVisibility(visible = expanded) {
            Text("Additional content", Modifier.padding(16.dp))
        }
    }
}
```

- Use `remember`d lambdas/objects where needed, and keep animated composables small so only the changing part recomposes.

## Animatable, springs, keyframes, and low-level control

- Use `Animatable` when you need imperative control: sequential animations, gesture-driven values, cancellation, `animateTo`/`snapTo`, or reading `value`/`asState`.
- Spring specs (`spring(dampingRatio, stiffness)`, or `Spring.DampingRatio*` constants) suit spatial/scale motion and interactive settle. Choose damped (no bounce) for most UI; use subtle bounce only for playful confirmations.
- `tween(durationMillis, easing = ...)` for simple fades; `keyframes { ... }` for staged values within one animation; `repeatable`/`infiniteRepeatable` with care for loading or attention cues.
- `cubic-bezier`/Material easing constants are available in Compose animation APIs; define project-level specs/tokens in a central file.
- Avoid manual `withFrameNanos` loops unless implementing custom physics; they bypass duration scale and are easy to make janky.

## Shared elements and navigation transitions

- Use shared element transitions (`SharedTransitionLayout`, `Modifier.sharedElement` / `sharedBounds` with `AnimatedContent` or `NavHost`) when supported by the project's Compose version. Provide stable `rememberSharedContentState(key = ...)` keys and test
  rapid navigation.
- Shared bounds are better for list-item-to-detail containers; shared elements for images/icons. Avoid sharing multiple overlapping elements that fight for z-order or have large differing clip shapes.
- Guard shared element APIs behind appropriate versions/dependencies; if the project does not include them, prefer standard navigation with simple fade/scale transitions or implement FLIP-like motion without adding heavy dependencies.
- With Navigation Compose, define enter/exit/popEnter/popExit transitions on destinations or the NavHost using standard Material fade/slide patterns. Keep navigation transitions short and avoid custom transitions that delay the destination's first meaningful
  content.
- Preserve back-stack correctness and saved state; don't replace navigation with animated state toggles unless the flow is not a real destination.

## Predictive back and system gestures (Android 15+ note)

- Android 15+ enables predictive back animations for apps that opt in/are configured appropriately. Use supported APIs (`PredictiveBackHandler` where available, or standard activity/fragment back integration) instead of overriding `onBackPressed` with custom
  blocking behavior.
- If the app targets predictive back, test back gesture previews for activities, dialogs, bottom sheets, and in-app navigation; avoid intercepting back in ways that break the system preview.
- Standard Material bottom sheets/dialogs handle back and predictive behavior; prefer them over custom animated overlays.
- Always provide a non-gesture back/close button and keep back semantics predictable.

## List item animations and content changes

- Use `Modifier.animateItem()` (or `animateItemPlacement` on older Compose) in `LazyColumn`/`LazyRow` with stable keys for insertion, removal, and reorder animations. Avoid animating items without stable keys.
- Keep row content lightweight; animating many simultaneously changing items can cause recomposition and layout jank. Prefer removing animations for bulk updates.
- For expandable list rows, animate the expanding content locally, and consider disabling size animations for very long lists.
- Use `AnimatedContent` with stable keys for counters/status labels inside rows rather than restructuring the row.

## Gesture-driven motion and physics

- Use `Modifier.pointerInput`/`draggable`/`anchoredDraggable` (or Material `SwipeToDismissBox`) for swipe/drag interactions, updating state from drag deltas and settling with a spring based on velocity.
- Use `decay`/`splineBasedDecay` for fling momentum, `Animatable` with `animateTo`/`animateDecay` for settling, and clamp bounds thoughtfully.
- Provide threshold feedback and cancellation/reversal; don't block scrolling or trap gestures. Avoid nested horizontal drag conflicts inside vertical lists.
- Ensure gesture-only actions have accessible button alternatives or custom semantics actions for TalkBack and switch access.
- Pair meaningful snap outcomes with haptics (`LocalHapticFeedback`) sparingly; respect system feedback settings and avoid continuous vibration.

## Accessibility and reduced motion

- Compose animation APIs honor system animation scale, but also consider `LocalMotionDurationScale`/accessibility settings when implementing custom loops. For users who remove animations, transitions should complete instantly or reduce to simple fades.
- Avoid auto-playing decorative loops where possible; if present, provide a setting or disable them for reduced-motion contexts.
- Ensure animated content doesn't hide required information until animation ends. Show final content and animate a visual cue instead of delaying content.
- Keep TalkBack focus stable during animations; avoid moving focus through animated transitions or announcing every frame. Announce meaningful state changes with semantics/live regions.
- Don't animate rapidly flashing content; keep motion subtle for vestibular comfort.

## Performance and recomposition

- Read animated values as late as possible (inside `Modifier.graphicsLayer` lambdas or draw lambdas) to avoid recomposing composables every frame. For example, use `Modifier.graphicsLayer { translationX = offset.value }` rather than passing animated floats
  into layout parameters.
- Prefer `Modifier.graphicsLayer`/`drawBehind` for transforms and alpha on large content; avoid animating layout dimensions of complex subtrees.
- Use `derivedStateOf` to limit invalidations, and keep state reads scoped to the composable that needs them.
- Profile recomposition with Layout Inspector/recomposition counts and record jank with Macrobenchmark/Perfetto if the project supports it. Check on a release build where possible.
- Avoid launching animations on every recomposition; remember animation state and trigger from events/state changes.

## Testing

- Compose UI tests can control the clock (`mainClock.autoAdvance = false`, `advanceTimeBy`) to assert intermediate states without real-time flakiness. Prefer asserting final semantics/content and absence of stuck overlays.
- Test rapid state changes: toggling while animating, navigating mid-transition, back during shared element motion, and process/config changes.
- Verify accessibility: TalkBack content descriptions, expanded state, selection state, and that reduced animation scale still leaves all content readable.
- Run on emulator with animation scale set to 0 and to 1 to confirm both paths; test release builds on device if available for jank. Record exact commands and results observed as evidence.

## Checklist

- [ ] Motion has clear purpose and uses standard Material specs/tokens
- [ ] `animate*AsState`/`updateTransition`/`AnimatedVisibility`/`AnimatedContent` used appropriately and interruptibly
- [ ] Shared element/navigation transitions have stable keys and handle rapid navigation
- [ ] Predictive back/back behavior is standard and doesn't trap users
- [ ] List item animations use stable keys and stay performant on bulk changes
- [ ] Gesture motion settles from current state with velocity and accessible alternatives
- [ ] System animation scale reduced-motion path verified; no content gated on animation completion
- [ ] Animated reads deferred to `graphicsLayer`/draw to avoid per-frame recomposition; jank checked
- [ ] Compose UI/clock tests and emulator/device checks recorded as evidence

