---
name: android-interface-craft
description: Android and Jetpack Compose interface craft covering Material 3 theming, dynamic color, typography and shapes, edge-to-edge and WindowInsets, Navigation Compose and Scaffold, adaptive layouts and window size classes, touch targets and ripples, state handling with remember and ViewModel hoisting, LazyColumn keys, TalkBack and semantics, font scaling, dark theme, loading, empty, and error states, and emulator or device QA.
---

# Android Interface Craft

Use this skill when designing, building, or reviewing Android UI with Jetpack Compose (with notes for Views where relevant). Follow Material 3 and Android platform conventions,
respect system insets and accessibility settings, and match the project's existing theme, navigation, and architecture.

## Material 3 theming and tokens

- Define colors through a Material 3 `ColorScheme` (primary, onPrimary, surface, surfaceVariant, outline, error, containers, etc.) rather than hardcoded hex values in composables.
- Support light and dark color schemes from the same semantic roles. If the project enables dynamic color, use `dynamicLightColorScheme` / `dynamicDarkColorScheme` on supported
  Android versions with a brand fallback.
- Use Material 3 typography roles (`displayLarge` through `labelSmall`) and shapes (`extraSmall` to `extraLarge`) consistently. Extend theme tokens for project-specific needs
  instead of scattering values.
- Check contrast for text, icons, containers, and disabled states in both themes. Never rely on color alone for status; pair with text, icon, or shape.
- Use Material 3 components (Button, FilledTonalButton, OutlinedButton, TextButton, Card, Surface, TopAppBar, NavigationBar, etc.) consistently and apply project style variants
  rather than reimplementing controls.

## Edge-to-edge, insets, and safe areas

- Modern Android targets draw edge-to-edge. Use `Scaffold` or `Modifier.windowInsetsPadding` / `Modifier.systemBarsPadding` / `safeDrawingPadding` / `imePadding` to keep content
  clear of status bars, navigation bars, display cutouts, and the keyboard.
- Do not hardcode top/bottom padding to dodge system bars. Consume insets from the appropriate scaffold padding values or inset modifiers, and avoid applying the same inset twice.
- Account for gesture navigation and 3-button navigation, landscape cutouts, and foldables. Test with display cutout simulation if the project supports it.
- For IME/keyboard: use `imePadding`, `BringIntoViewRequester` on focused fields, and scrollable forms so inputs and primary buttons remain visible.
- Avoid placing critical controls flush against screen edges where system gestures can conflict; leave comfortable margins.

## Navigation and app shell

- Use Navigation Compose with type-safe routes when the project supports it; keep destinations small and route arguments explicit. Prefer a single top-level `NavHost` integrated
  with `Scaffold`.
- Top app bars should show a clear title, optional navigation icon with an accessible content description, and a small number of actions. Overflow secondary actions into a menu.
- Bottom navigation (`NavigationBar`) is for 3–5 top-level destinations; use `NavigationRail` on medium/expanded windows when appropriate. Do not use bottom bars for fewer than 2
  or more than 5 primary destinations.
- Preserve back behavior expected by Android: system back and predictive back where supported. Avoid custom back interception that traps users; use `BackHandler` only for genuinely
  stateful cases like closing an unsaved form.
- Model dialogs and bottom sheets as state in the screen/ViewModel, not ad hoc navigation destinations, and restore them correctly across configuration changes when appropriate.
- Support deep links and verify they land with a sensible back stack rather than duplicating the start destination.

## Adaptive layouts and window size classes

- Use window size classes or `BoxWithConstraints`/available width to adapt layouts for compact, medium, and expanded windows instead of device hardcoding.
- On expanded widths, consider list-detail panes, navigation rails, and readable max content widths. On compact widths, stack content and prioritize primary actions.
- Use `WindowSizeClass` from Material adaptive libraries if the project already includes them; otherwise use simple measured breakpoints consistently.
- Support multi-window/split-screen and foldables: layouts should resize without clipping, losing state, or assuming portrait orientation.
- Lock orientation only when product requirements demand it; otherwise verify rotation and state preservation.

## Touch targets, feedback, and controls

- Minimum touch target ~48×48dp with adequate spacing. Expand clickable regions for small icons using `minimumInteractiveComponentSize` or padding/semantics.
- Prefer Compose controls: `Button`, `IconButton`, `FilledIconButton`, `Switch`, `Checkbox`, `RadioButton`, `Slider`, `TextField`, `ExposedDropdownMenuBox`, `ModalBottomSheet`.
  Custom controls need ripple/indication, disabled and pressed states, and correct semantics.
- Use `clickable`/`selectable` with role (`Role.Button`, `Role.Checkbox`, `Role.Tab`) so TalkBack announces correctly. Don't use raw `pointerInput` detection for standard buttons.
- Keep ripple indication unless the design system intentionally supplies another accessible feedback mechanism. Respect haptics from platform components and avoid adding vibration
  on every tap.
- Disabled controls should look disabled and not be clickable; loading buttons should communicate busy state and prevent duplicate taps.

## State in Compose

- Hoist state to the smallest common ancestor or to a ViewModel/UDF state holder for screen-level state. Composables should be stateless where practical and receive state plus
  callbacks.
- Use `remember { mutableStateOf(...) }` for ephemeral local UI state; use `rememberSaveable` for state that must survive configuration changes and process recreation (text input,
  selected tab, scroll keys).
- Screen state comes from a ViewModel exposing a single immutable UI state (often via `StateFlow`). Collect with `collectAsStateWithLifecycle()` to stop collection when the UI is
  not visible.
- Do not store Android `Context`, views, or activity references in ViewModels or long-lived composable state; avoid leaking resources.
- Derived values should use `derivedStateOf` only when upstream state changes often and derivation is expensive; otherwise compute simply.
- Preview stateful screens by passing explicit state values and no-op callbacks.

## Lists, scrolling, and performance

- Use `LazyColumn`/`LazyRow`/`LazyVerticalGrid` with stable `key` values on items to preserve state and minimize recomposition. Avoid index keys for mutable lists.
- Provide `contentType` when rows have varied layouts, and keep item composables lightweight. Avoid nested scrollables in the same direction without fixed heights and clear sizing.
- Add `contentPadding` so first/last items clear app bars and navigation bars; don't wrap a lazy list in a vertically scrolling parent.
- For huge lists configure appropriate page loading and placeholders; prefer Paging if the project already uses it. Provide stable placeholders/keys to avoid scroll jumps.
- Use `Modifier.clickable` with proper role on the whole row for touch, while keeping inner controls (switch, menu) individually accessible.
- Avoid recomposing the entire list on each keystroke; isolate frequently changing values into small composables and use `remember` for expensive computed objects.

## Accessibility and text scaling

- Provide `contentDescription` for meaningful icons/images and `null` for decorative ones. Icon-only buttons must have a content description or visible-label semantics.
- Use `Modifier.semantics` to set `role`, `contentDescription`, `stateDescription`, `heading()`, `selected`, `disabled`, and live region announcements where appropriate. Use
  `mergeDescendants = true` for grouped rows if needed.
- Support font scale: use `sp` for text, avoid fixed heights that clip larger text, and test at large font scale and display size. Two lines or flexible layouts beat hard
  truncation for important content.
- Ensure logical reading/traversal order for TalkBack. Do not block accessibility services with full-screen custom touch overlays.
- Provide non-gesture alternatives for swipe/drag actions and confirm destructive actions with accessible dialogs.
- Test with TalkBack, Switch Access if feasible, and high contrast/color correction settings.

## Loading, empty, error, and offline states

- Use `CircularProgressIndicator` with context, or skeleton placeholders matched to content layout. Avoid indefinite spinners without error handling.
- Empty states explain what will appear and offer a primary action; keep them centered and reachable inside scroll containers so they don't disappear when the keyboard opens.
- Show errors inline for recoverable cases and with clear retry. Expose user-friendly messages, not raw exceptions or HTTP codes alone.
- Preserve loaded content during refresh; use `PullToRefreshBox` if using Material 3 pull-to-refresh. Indicate stale/offline state subtly and allow retry.
- Announce error/success state through a snackbar or inline message with appropriate semantics; ensure snackbar actions are reachable and not hidden by insets.

## Emulator and device QA

- Build/install with the project's existing Gradle tasks; do not change versions or add emulator images without approval.
- Verify on compact phone and, if supported, tablet/expanded emulator size, rotation, dark theme, large font scale, and gesture navigation.
- Test keyboard/IME behavior in forms, back navigation and predictive back, edge-to-edge insets, and device cutouts. Check TalkBack traversal for main flows.
- Capture screenshots for key screens/states and record exact commands, device/ emulator API level, and results observed as evidence.
- Run unit and Compose UI tests where the project has them; report only checks actually run.

## Checklist

- [ ] Material 3 `ColorScheme`, typography, and shapes used with light/dark parity
- [ ] Edge-to-edge insets, cutouts, IME keyboard, and landscape handled properly
- [ ] Navigation Compose shell, bars, back behavior, deep links, and state restore work
- [ ] Compact/medium/expanded layouts adapt without clipping or losing state
- [ ] Touch targets ~48dp, controls have indication/disabled/pressed states and correct roles
- [ ] State hoisted appropriately; `rememberSaveable` used where needed; UI state immutable and lifecycle-collected
- [ ] Lazy lists use stable keys/content padding and avoid nested scroll issues
- [ ] TalkBack descriptions/semantics, font scale, and gesture alternatives verified
- [ ] Loading, empty, error, offline, and refresh states covered
- [ ] Emulator/device QA screenshots and checks recorded as evidence

