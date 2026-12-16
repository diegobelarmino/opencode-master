---
name: react-native-expo-ui
description: React Native and Expo UI craft covering Expo Router and navigation patterns, native stack, tabs, and sheets, safe areas and insets, Reanimated and Gesture Handler notes, FlashList and FlatList keys, keyboard handling, TextInput styling and zoom, iOS and Android platform differences, font scaling, dark mode, icons and splash, Expo config awareness, EAS build and update notes, Hermes and JS thread performance, accessibility, and project-installed testing tools.
---

# React Native and Expo UI Craft

Use this skill when building or reviewing UI in React Native + Expo projects. Respect native platform conventions, use the libraries already installed in the project, and verify behavior on both iOS and Android where possible. Avoid assuming an Expo SDK
version or adding dependencies without approval.

## Project discovery first

- Read `package.json`, `app.json`/`app.config.*`, `babel.config.*`, and the router/app directory layout to identify Expo SDK/router setup, installed UI, animation, icon, and testing libraries.
- Follow the project's TypeScript paths, component primitives, theme/token provider, and lint rules. Reuse existing components before adding new ones.
- Check whether the project uses Expo Router or another navigation library, and whether it uses Expo-managed or bare/prebuild workflow.
- Read existing screens for patterns around safe areas, keyboard avoidance, theming, data loading, and error handling.

## Expo Router and navigation patterns

- Use file-based routes according to the project's Expo Router version. Keep route groups clear and avoid duplicating stack/screen configuration across layouts.
- Use native stacks for platform-standard push/pop behavior and gestures; use bottom tabs for 3–5 top-level destinations. Configure titles, headers, tab labels/icons, and accessibility labels consistently.
- Present modals/sheets with native modal presentation where available; avoid faking full-screen routes with absolutely positioned overlays unless needed.
- Route params should be serializable and validated; handle missing/invalid params with a safe fallback screen rather than crashing. Support deep links and refreshing/reloading a route with sensible state.
- Keep navigation state and auth redirects explicit; avoid loops in redirect effects. Use route groups for auth vs app areas.
- Expose header buttons with proper hit areas and accessibility labels; avoid custom headers unless using safe-area insets and platform conventions.

## Safe areas, insets, and layout

- Use the project's safe-area library (`react-native-safe-area-context` commonly with Expo Router) and hooks like `useSafeAreaInsets`; avoid hardcoded status bar heights. Prefer `SafeAreaView` edges or inset padding intentionally.
- Handle notches, Dynamic Island, Android status/cutout bars, and gesture navigation. Apply bottom inset padding to fixed footers and content behind absolute bottom bars.
- Use `KeyboardAvoidingView` (platform behavior differs) or the project's keyboard handling pattern plus scrollable containers so inputs remain visible. On Android, `android:windowSoftInputMode` / edge-to-edge settings in app config may matter; check project
  configuration rather than guessing.
- Use flex layouts and percentage/flexible widths; cap content on tablets if the project supports them. Verify rotation if allowed and small/large phones.
- Avoid absolute-positioned bottom controls without safe-area and keyboard awareness.

## Styling, theming, and dark mode

- Reuse the project's design tokens/theme (StyleSheet, themed components, NativeWind, Restyle, Tamagui, etc.) rather than raw hex values in screens.
- Support light and dark mode using `useColorScheme()` or the project's theme provider; ensure system status bar/navigation bar appearance matches.
- Style with `StyleSheet.create` or established styling library; keep variants composable and typed. Avoid inline style objects created heavily in lists where they cause unnecessary re-renders (layout/style objects are stable when created once).
- Respect platform fonts: use system fonts or project-loaded fonts deliberately; set explicit `fontSize`/`lineHeight` where needed and test with font scaling.
- Handle dynamic type/`allowFontScaling`: don't disable font scaling broadly on text unless required for a specific control; use `maxFontSizeMultiplier` intentionally when necessary and ensure layouts wrap rather than clip.

## Platform differences

- iOS and Android differ in shadows/elevation (`shadow*` vs `elevation`), ripple vs opacity press feedback, haptics, default fonts, and modal presentation. Verify both and use project helpers that encapsulate platform behavior.
- Use `Pressable`/`TouchableOpacity` with proper `android_ripple` or pressed styling on Android and accessible press states. Minimum touch target ~44pt iOS / ~48dp Android; expand hitSlop for small icons.
- Haptics: use `expo-haptics` only if installed, sparingly and at meaningful moments; respect platform behavior and avoid haptic loops.
- Status bar: configure with the project's Expo status bar component or config, ensuring correct style in light/dark modes and on overlays.
- Test Android back button/hardware back and iOS swipe-back behavior; don't leave screens with unhandled back state or lost edits.

## Lists, images, and media

- Prefer `FlashList` when installed for large lists; otherwise use `FlatList`. Provide stable `keyExtractor` using server IDs, not array index for mutable data.
- Keep `renderItem` components memoized and stable; pass only needed fields and avoid inline heavy closures that defeat reuse. Tune `estimatedItemSize` for FlashList based on realistic row measurements.
- Avoid nesting virtualized lists in the same direction inside scroll views; use list headers/footers and sections appropriately.
- Images: use the project's image component (`expo-image` if present, or RN `Image`) with explicit dimensions/aspect ratio or `contentFit`, placeholders, caching, and accessible labels for meaningful images (decorative ones hidden). Downsize/choose formats for
  remote images when possible.
- Handle loading, empty, error, and refresh states; keep list heights stable with skeletons/placeholders and pull-to-refresh where platform-appropriate.

## TextInput, forms, and keyboard

- Always provide visible labels or accessible labels; placeholder is not a label. Use `accessibilityLabel`/`aria-label` where visual labels are absent.
- Set appropriate `keyboardType`, `autoCapitalize`, `autoCorrect`, `textContentType`, `autoComplete`, and `returnKeyType` for the field.
- On iOS, font size around 16 or adequate line height avoids odd scroll/zoom behavior in some contexts; keep inputs readable and tap-friendly.
- Handle focus/blur validation, inline error text with accessible announcements (`accessibilityLiveRegion` on Android, `AccessibilityInfo.announceForAccessibility` or equivalent), pending submit states, and double-submit protection.
- Ensure submit buttons remain visible above the keyboard and scrollable form content isn't obscured. Test with the software keyboard on both platforms.
- Keyboard dismiss behavior: use project patterns (`Keyboard.dismiss`, `keyboardShouldPersistTaps`) carefully so tapping buttons works on first tap.

## Animation and gestures

- Use `react-native-reanimated` only as installed/configured by the project (Babel plugin requirements matter). Prefer its worklet-based animations for gesture-driven and 60fps UI-thread motion over `Animated` loops that run on the JS thread.
- `react-native-gesture-handler` for pan/pinch/swipe/sheet gestures, composed with Reanimated shared values. Avoid conflicting with scroll views; test cancellation and gesture handoff.
- Animate transform and opacity; avoid animating layout props in heavy lists. Keep durations short and consistent with project tokens; respect reduce motion via `AccessibilityInfo.isReduceMotionEnabled()` or the project's hook and disable large motion.
- Native stack transitions/sheet presentations are preferred over custom JS transitions. If using a sheet library already present, verify keyboard and accessibility behavior.
- Remember RN `Animated`/Reanimated styles must be read safely; do not attach worklets incorrectly. Guard optional native modules.

## Icons, splash, and app config awareness

- Use the project's icon library (for example `@expo/vector-icons` or SF Symbols/ custom SVGs if installed) and provide accessible labels for icon-only buttons.
- Configure app icon, splash screen, adaptive icon, orientation, scheme, and permissions in `app.json`/`app.config.*` consistently with project setup; do not add plugins/permissions without understanding their native impact.
- Avoid editing native `ios/` or `android/` directories unless the project is prebuilt/bare and the task requires it; check config plugin support first.
- EAS build/update awareness: config changes may require a new native build, while JS-only changes may be deliverable via updates if the project uses EAS Update. Don't claim runtime config changes ship via OTA; mention build implications to the user when
  relevant.

## Performance

- Keep the JS thread responsive: avoid heavy computation during render, debounce search, memoize expensive selectors, and avoid large context values causing wide re-renders.
- Prefer Hermes-friendly code patterns as used by the project; avoid unnecessary polyfills. Measure with React DevTools profiler/Expo performance tooling when available.
- Split large screens into components and use `React.memo`/stable callbacks where profiling shows re-render cost; don't blanket-memoize everything.
- Images are a common memory/Jank culprit: size them appropriately, avoid huge decoded bitmaps in lists, and unload offscreen heavy media.
- Use `InteractionManager`/deferred work or transition APIs for heavy screen entry work if needed; avoid blocking navigation with synchronous work.

## Accessibility

- Provide `accessibilityLabel`, `accessibilityRole`, `accessibilityState` (selected/disabled/checked/expanded/busy), `accessibilityHint` when helpful, and `accessible` grouping on custom pressables.
- Use `onAccessibilityTap`/`accessibilityActions` only for custom gestures, and never make accessibility the only missing piece for tappable views; native buttons/Pressable with role work.
- Support font scaling, high contrast, and reduce motion settings. Test with TalkBack and VoiceOver where possible.
- Announce dynamic errors/success with polite/assertive live region behavior suitable for the platform; avoid double announcements.
- Ensure focus order follows reading order and modal/sheet content is trapped and restored appropriately; check both platforms' screen readers.

## Testing and QA

- Use installed tooling: Jest with React Native Testing Library and/or Expo/Detector utilities if configured; do not assume test libraries not in `package.json`. Do not add test dependencies without approval.
- Component tests should assert user-visible text/roles, accessibility labels, and callbacks; mock native modules and navigation per existing setup.
- Run TypeScript checks, lint, and existing tests with the project scripts. For device behavior, run Expo dev/build commands already configured if available; record exact commands and observed results.
- Test both iOS and Android where feasible (simulators/emulators/Expo Go if project supports) for safe areas, keyboard, back behavior, dark mode, large text, and lists. Capture screenshots for key screens/states as evidence.
- Check no missing Expo config assumptions, no hardcoded secrets in client code or app config, and no untrusted content rendered as raw HTML/WebView without sanitization.

## Checklist

- [ ] Expo Router/native stack/tabs/modals follow project structure and platform conventions; deep links/back work
- [ ] Safe areas, notches, Dynamic Island, Android insets, keyboard, and rotation handled
- [ ] Theme tokens and dark mode consistent; status bar matches theme
- [ ] iOS/Android platform differences (press feedback, shadows, haptics) verified
- [ ] Lists use stable keys, memoized rows, and proper image sizing/loading
- [ ] Inputs have labels, correct keyboard types, inline errors, pending states, and remain visible above keyboard
- [ ] Reanimated/Gesture Handler used as installed; reduce motion respected
- [ ] Icons/splash/app config handled intentionally; native build implications understood
- [ ] JS-thread performance reviewed; heavy renders/images avoided
- [ ] Accessibility roles/labels/states and screen-reader flows checked
- [ ] Existing typecheck/lint/tests and device/emulator QA evidence recorded

