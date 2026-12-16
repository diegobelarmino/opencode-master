---
name: flutter-ui-craft
description: Flutter UI craft covering Material 3 and Cupertino adaptation, ThemeData, ColorScheme, text themes and tokens, responsive layouts with LayoutBuilder, MediaQuery and SafeArea, adaptive navigation, lists and slivers with keys, agnostic state management choices, implicit and explicit animations, transitions, hero, AnimatedBuilder and curves, Semantics and text scaling accessibility, performance with const widgets and RepaintBoundary, widget and golden tests, and device QA.
---

# Flutter UI Craft

Use this skill when building or reviewing Flutter app UI. Follow Material 3 and platform-adaptive conventions where appropriate, respect Flutter's widget lifecycle and rebuild
model, and verify on realistic device sizes and themes. Match the project's existing state management, theming, and lint setup.

## Theming and design tokens

- Define `ThemeData` with `useMaterial3: true` (where supported by the project's Flutter version), explicit `ColorScheme` light/dark, `TextTheme`, shape/radius conventions, and
  component themes for buttons, inputs, cards, etc.
- Use semantic color roles (`colorScheme.primary`, `surface`, `onSurface`, `outline`, `error`, containers) rather than raw `Color(0xFF...)` in widgets. Extend via `ThemeExtension`
  for project-specific tokens (spacing, radii, custom semantic colors) rather than global constants scattered around.
- Support both light and dark themes from the same tokens and verify contrast. Respect `MediaQuery.highContrastOf(context)` where custom colors need it.
- Choose platform adaptation deliberately: Material 3 across platforms is fine for cross-platform product UI; use Cupertino widgets/adaptive constructors where iOS-native look and
  feel is expected. Don't mix Material and Cupertino controls arbitrarily on the same screen.
- Use `Theme.of(context)`/`DefaultTextStyle` for typography instead of hardcoded styles; keep text scale and font family consistent.

## Responsive and adaptive layout

- Build mobile-first and adapt using `LayoutBuilder`, `MediaQuery.sizeOf(context)`, `constraints`, and `Flex`/`Wrap`/`GridView`/`CustomScrollView`. Read only the specific
  MediaQuery aspect you need (`sizeOf`, `paddingOf`, `textScalerOf`) to limit rebuild scope.
- Use `SafeArea` for content near notches/home indicator/status bars, and `MediaQuery.paddingOf(context)` for custom fixed headers/footers. Avoid hardcoded status bar heights. Test
  edge-to-edge configurations.
- Responsive breakpoints: define a small set of width classes and use them consistently (for example compact single column, medium two-pane/rail, expanded max-width content or
  multi-column). Test phones, tablets, and landscape; cap reading width on wide windows.
- Use `Expanded`/`Flexible` inside `Row`/`Column` to avoid overflow; use `FractionallySizedBox`, `AspectRatio`, and `ConstrainedBox` for proportional sizing. Always handle
  `TextOverflow.ellipsis`/`maxLines` intentionally and provide full text elsewhere where needed.
- Avoid fixed pixel heights for text containers that break at large text scale; use `IntrinsicHeight` sparingly (costly) and prefer flexible layouts.
- Keyboard: wrap forms in `SingleChildScrollView` or scrollable views and use `resizeToAvoidBottomInset`/`viewInsets` to keep focused fields and actions visible. Verify on both
  platforms and with the keyboard open.

## Adaptive navigation and app shell

- Use `Scaffold` with `AppBar`, `NavigationBar` (Material 3 bottom navigation) for 3–5 top-level destinations, `NavigationRail` on wider layouts, and `Drawer` for secondary or
  many-destination navigation. Use Cupertino tab bar/ navigation if the project targets iOS-native chrome.
- Configure routes/`go_router` (if installed) or `Navigator` consistently with the project. Keep navigation state serializable where practical, handle deep links, and avoid pushing
  duplicate screens in loops.
- Back behavior: rely on platform-appropriate back handling and `PopScope` only for unsaved changes/confirmation with correct semantics. Test Android system back/predictive
  behavior and iOS interactive back gesture.
- Use `AppBar` actions with tooltip/accessible labels; keep titles concise and follow platform scroll-under/tint conventions from the project theme.
- Restore state across tab switches where expected using `IndexedStack` or state management; avoid rebuilding heavy tabs unnecessarily.

## Lists, slivers, and content structure

- Use `ListView.builder`/`ListView.separated` for long uniform lists and `CustomScrollView` with slivers (`SliverList`, `SliverGrid`, `SliverAppBar`, `SliverToBoxAdapter`) for
  complex scroll compositions.
- Provide stable `Key`s for stateful/reorderable list items (`ValueKey(item.id)`); do not use index keys for mutable collections.
- Keep item widgets lightweight and `const` where possible; avoid heavy work or network calls in `build`. Extract row widgets into separate classes for better rebuild isolation.
- Use `SliverAppBar`/collapsing headers with care; verify they don't obscure content or break accessibility focus and work with large text.
- Handle loading (skeletons/placeholders matching layout), empty (explanation + primary action), error (retry), and pull-to-refresh (`RefreshIndicator` or Cupertino) consistently.

## State management (agnostic) and rebuild discipline

- Follow whatever the project already uses — `setState` for local screen state, or Provider, Riverpod, Bloc/Cubit, GetX, or another established solution for shared state. Do not
  introduce a new state-management package without approval.
- Keep state ownership close to where it is used; hoist only when shared. Separate UI state from business logic; expose immutable state and explicit events/methods.
- Use `StatefulWidget` when state is local and simple; avoid putting everything into one giant widget. Split into small widgets so rebuilds stay local.
- Avoid expensive work in `build`/`initState`; use `FutureBuilder`/`StreamBuilder` or state management to load data, handle connection states explicitly, and cancel
  subscriptions/timers in `dispose`.
- Use `ValueNotifier`/`ListenableBuilder`, `AnimatedBuilder`, or selector-style providers to rebuild only the parts of the tree that depend on the changing value.
- Keep `BuildContext` usage async-safe: check `context.mounted` after awaits before using `Theme`, `Navigator`, or `ScaffoldMessenger`.

## Motion, transitions, and interactions

- Choose implicit animations (`AnimatedContainer`, `AnimatedOpacity`, `AnimatedSwitcher`, `AnimatedCrossFade`, `AnimatedAlign`, `AnimatedPadding`) for simple state-driven changes;
  keep durations short (~150–300ms) and curves standard (`Curves.easeOutCubic`, `Curves.fastOutSlowIn`, project tokens).
- Use explicit `AnimationController` with `TickerProviderStateMixin` for coordinated/gesture-driven motion; dispose controllers and mixins properly.
- `AnimatedSwitcher` needs distinct keys per child to animate changes; `Hero` tags must be unique and stable across routes and not duplicated in the same tree. Verify hero
  content/back navigation and rapid taps.
- Page/route transitions: use project/theme `PageTransitionsTheme` or router transitions; keep native-feeling platform transitions and avoid heavy custom transitions that delay
  content.
- Animations must not block UI/taps; handle rapid state changes without leaks or stuck overlays. Respect reduced motion via `MediaQuery.disableAnimationsOf(context)` (or equivalent
  accessibility flag) and reduce/disable large motion. Respect `MediaQuery.accessibleNavigationOf(context)` for route/transition timing where appropriate.
- Feedback: use Material ripple/InkWell or platform-appropriate press feedback with proper hit targets; haptics via `HapticFeedback` sparingly and only at meaningful moments,
  respecting platform behavior.

## Accessibility and semantics

- Add `Semantics` labels, hints, values, and flags (`button: true`, `selected`, `enabled`, `header`, `liveRegion`) where native widget semantics aren't enough. Use
  `ExcludeSemantics` for decorative content and `MergeSemantics` for grouped rows where sensible.
- Icon-only buttons need `tooltip` and/or semantic labels; images need `semanticLabel` for meaningful content and `excludeFromSemantics` for decorative ones.
- Support text scaling: avoid fixed-height text boxes, allow wrapping, test at large `textScaleFactor`/text scaler. Expose logical reading order in stacks and avoid custom painters
  without semantics representatives.
- Minimum touch targets ~48dp (Material) with spacing; use `materialTapTargetSize` / `InkWell`/standard widgets. Ensure custom gestures have button/action alternatives for screen
  readers.
- Announce dynamic errors and status changes using `Semantics(liveRegion: true)` or platform-consistent mechanisms without over-announcing.
- Test with TalkBack/VoiceOver, large text, bold text, high contrast, and Reduce Motion where available.

## Performance

- Use `const` constructors wherever possible and split large `build` methods into small widgets with focused dependencies to limit rebuilds.
- Avoid allocating heavy objects/controllers in `build`; create once in state, use `final` fields, and dispose controllers/resources.
- Use `RepaintBoundary` around expensive independently animating subtrees or complex charts when profiling shows repaint cost; don't wrap everything blindly.
- Prefer `ListView.builder`/slivers over `Column` with many children; use `itemExtent`/`prototypeItem` (where supported) for uniform rows if it improves scroll performance without
  breaking large text.
- Optimize images: appropriate resolutions, `cacheWidth`/`cacheHeight` where supported, and project image caching/loading packages if present.
- Profile with Flutter DevTools (performance overlay, rebuild stats, widget inspector) on a profile/release build; avoid `Opacity`/`Clip` on large rotating subtrees where
  `FadeTransition`/shader masks suffice.

## Testing and device QA

- Use the project's existing test setup: unit tests, widget tests with `WidgetTester`, and golden tests if already configured. Do not add packages without approval.
- Widget tests should pump the app/theme wrapper, set surface sizes for key breakpoints, enter text/tap by semantic labels or keys, and pump animations with `pumpAndSettle` only
  when there are no infinite animations.
- Golden tests should cover light/dark, key breakpoints, loading/empty/error, and large text if the project uses goldens; review diffs visually rather than blindly updating.
- Run `flutter analyze`, existing tests, and `dart format --output=none --set-exit-if-changed` if configured. Build/run on an emulator/simulator or device if available and record
  exact commands and results observed.
- Device QA: test phone/tablet sizes, landscape, safe areas/notches, keyboard, text scaling, dark mode, navigation back behavior, and scroll performance. Capture screenshots for
  key screens/states as evidence.

## Checklist

- [ ] `ThemeData`/`ColorScheme`/`TextTheme`/`ThemeExtension` tokens used with light/dark parity and contrast
- [ ] Material/Cupertino adaptation intentional; navigation bars/rail/drawer and routes follow platform conventions
- [ ] `SafeArea`, insets, keyboard, orientation, and breakpoints handled with `LayoutBuilder`/`MediaQuery`
- [ ] Lists/slivers use builders, stable keys, and light item widgets
- [ ] State management matches project; rebuilds localized; async context checks and disposal handled
- [ ] Implicit/explicit animations, Hero/route transitions, reduced motion, and interaction feedback verified
- [ ] Semantics labels/flags, text scaling, touch targets, and screen-reader flows checked
- [ ] `const` usage, rebuild isolation, `RepaintBoundary` where profiled, image sizing, and DevTools profiling done
- [ ] Widget/golden/unit tests and `flutter analyze` results recorded
- [ ] Emulator/device QA screenshots across sizes/themes/text scale recorded

