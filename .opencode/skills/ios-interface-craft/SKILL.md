---
name: ios-interface-craft
description: iOS app interface craft for SwiftUI and UIKit projects covering clarity, hierarchy, and depth principles, safe areas and Dynamic Island, navigation stacks and tab bars, sheets, typography and Dynamic Type, semantic colors and dark mode, touch targets and haptics, lists and forms, loading, empty, and error states, VoiceOver and Reduce Motion accessibility, platform conventions, and simulator or device QA.
---

# iOS Interface Craft

Use this skill when designing, building, polishing, or reviewing an iOS app UI with SwiftUI or UIKit. Respect iOS platform conventions, safe areas, system materials, and
accessibility settings; keep changes aligned with the project's existing design system and minimum deployment target.

## Platform principles

- **Clarity:** content and controls are easy to understand at a glance. Use system typography, clear labels, concise copy, and one primary action per screen.
- **Deference:** chrome and decoration support content. Prefer system materials, subtle separators, and standard navigation over custom heavy chrome.
- **Depth and continuity:** use navigation stacks, sheets, and transitions to communicate hierarchy and spatial relationships consistently.
- **Platform conventions beat web conventions:** use native back navigation, swipe-back where appropriate, system controls, and established gestures (pull-to-refresh, swipe
  actions) unless the product has a strong, tested reason otherwise.
- **Adaptation:** respect light/dark mode, Dynamic Type, bold text, increased contrast, Reduce Motion, Reduce Transparency, and landscape/iPad layouts.

## Layout, safe areas, and device geometry

- Let content respect safe areas by default. Use `safeAreaInset` in SwiftUI or proper constraint guides in UIKit for pinned bars and custom headers instead of hardcoded top/bottom
  pixel offsets.
- Be aware of the Dynamic Island, status bar, home indicator, rounded corners, and camera housing. Do not place critical content or tap targets under them.
- Use flexible spacing and stacks rather than fixed frames for layouts that must adapt across iPhone sizes, iPad, and split view. Cap readable content widths on iPad instead of
  stretching forms edge to edge.
- Keyboard avoidance: ensure focused inputs and primary buttons remain visible. Use scrollable containers for forms so content can move above the keyboard.
- Avoid relying on a single device size for hit target placement; test compact and large phones plus iPad where supported.

## Navigation, tabs, and sheets

- Use `NavigationStack` (or `NavigationView` only for older deployment targets) with clear titles, back behavior, and toolbar actions. Keep the navigation bar title concise; use
  large titles consistently per project convention.
- Prefer toolbar buttons for screen-level actions and place primary actions where users expect them. Ensure toolbar buttons have accessible labels.
- Tab bars: 2–5 top-level destinations, each with a clear icon and short label, preserving state per tab and showing selected state. Use `NavigationStack` per tab rather than
  cross-tab pushing.
- Present modal tasks in sheets; confirmation and short choices in alerts or confirmation dialogs. Use full-screen covers only for focused flows that shouldn't be dismissed
  accidentally.
- Support sheet detents purposefully (medium/large) and keep content usable at the smallest detent; don't hide required controls behind a drag gesture.
- Avoid custom back buttons unless needed; if you customize, preserve swipe-back and correct accessibility labels/traits.
- Deep links and state restoration should land on the right navigation destination without stacking duplicate screens.

## Typography and Dynamic Type

- Use system text styles (largeTitle, title, headline, body, callout, subheadline, footnote, caption) or project-defined tokens built on them. Avoid fixed pixel font sizes for body
  content.
- Ensure text scales with Dynamic Type. Use `@ScaledMetric` for custom spacing or icon sizes tied to text, and avoid fixed frame heights that clip larger text.
- Test at large accessibility sizes; layout should reflow vertically, allow multi-line labels, and keep controls reachable. Avoid `lineLimit(1)` on content users must read.
- Use font weights for hierarchy, not excessive sizes. Keep body copy readable with comfortable line spacing.

## Color, materials, and dark mode

- Prefer semantic system colors (`Color.primary`, `secondary`, `background`, `label`, `separator`, `systemBackground`, etc.) or project semantic tokens with light/dark variants.
  Avoid hardcoded hex values in views.
- Verify contrast in both light and dark modes, and with Increase Contrast if the app supports it. Never rely on color alone for status or selection.
- Use materials (`ultraThinMaterial`, `.regularMaterial`) for bars, overlays, and sheets to preserve context; check legibility over varied content and with Reduce Transparency
  enabled.
- Accent color should indicate interactive controls consistently; tint destructive actions with system red and confirm destructive operations.

## Touch targets, controls, and haptics

- Minimum touch target ~44×44pt, with adequate spacing between adjacent controls. Expand hit areas for small icons rather than enlarging visual chrome.
- Use controls suited to iOS: `Button`, `Toggle`, `Picker` (menu, segmented, wheel), `Slider`, `TextField`, `TextEditor`, `DatePicker`, `List` rows.
- Prefer standard button styles (`.borderedProminent`, `.bordered`, plain) and keep custom styles consistent. Provide pressed/disabled/loading visual states.
- Use haptics sparingly for meaningful feedback: selection changes, toggles, success/error notifications, drag snap. Respect system settings and avoid haptics on every tap or in
  rapid loops. See `ios-motion-and-transitions`.

## Lists, forms, and content organization

- Use `List`/`Form` (or `UICollectionView` with compositional layouts) for standard grouped content, swipe actions, and sections. Use stable identifiers for rows to preserve state
  and animate updates correctly.
- Keep row layouts readable: leading icon/avatar, clear title, secondary detail with truncation and accessible full value, trailing accessory/status.
- Provide swipe actions for common secondary actions with accessible alternatives elsewhere (context menu or detail actions); destructive swipe actions should require confirmation
  where data loss is significant.
- Forms: group related fields in sections with concise headers/footers; show validation errors inline with clear text and accessibility announcements.
- Search: use `.searchable` or native search patterns; keep search state clear and provide empty/no-results states.

## Loading, empty, error, and offline states

- Use native progress indicators (`ProgressView`) with context; for list loading, consider redacted placeholders or skeleton views that match layout.
- Empty states should explain what will appear and offer a primary action. Make them visually intentional, not just blank screens.
- Errors should be actionable, non-technical where possible, and offer retry. Use alerts for critical blocking errors; inline messages for recoverable ones.
- Offline/network loss: preserve cached content, show a subtle status, and allow retry. Do not block reading already-loaded content.
- Pull-to-refresh should work with native list/scroll views and provide feedback.

## Accessibility

- **VoiceOver:** provide meaningful labels, hints where helpful, and correct traits for buttons, headers, images, toggles, and custom controls. Group related row content sensibly
  with `accessibilityElement(children:)` and `.accessibilityLabel`/`.accessibilityValue`. Hide decorative images from accessibility.
- Dynamic Type, bold text, increased contrast, Reduce Motion, Reduce Transparency, and button shapes must all remain usable.
- Custom gestures (swipe, drag, long press) need accessible alternative actions (custom actions, buttons, context menus).
- Focus order should follow visual reading order; when presenting sheets or new screens, ensure focus moves logically and returns on dismiss.
- Announce important state changes (errors, completion) without spamming.

## Platform conventions and assets

- Use SF Symbols with appropriate weights/scales and accessibility labels; avoid hand-drawn icons that mimic system symbols inconsistently.
- Provide app icon, launch screen, and supported orientations per project configuration. Respect safe area and system appearance in launch assets.
- Follow system share sheets, document pickers, and permission prompts rather than custom reimplementations.
- Localize user-facing strings, use date/number formatters with locale, and test right-to-left layouts if the app supports RTL.

## Simulator and device QA

- Build and run with the project's existing scheme (Xcode or `xcodebuild`), and check the deployment target before using newer APIs.
- Test in simulator across compact and large iPhone sizes and iPad if supported; rotate where orientation is allowed; test dark mode and large Dynamic Type.
- Use Accessibility Inspector and VoiceOver in simulator; test real-device performance and haptics when available.
- Capture screenshots for key screens/states and record the exact commands or simulator/device used as evidence.
- Verify no clipped text, no controls under safe areas/keyboard, and consistent navigation state after push/pop, tab switches, sheets, and deep links.

## Checklist

- [ ] Uses system typography/tokens with Dynamic Type support; no clipped text
- [ ] Safe areas, Dynamic Island, home indicator, keyboard, and iPad layouts handled
- [ ] Navigation stacks, tab state, sheets, toolbar actions, and back behavior follow platform conventions
- [ ] Semantic colors, dark mode, contrast, and materials verified
- [ ] Touch targets ~44pt, controls have pressed/disabled/loading states, haptics purposeful
- [ ] Lists/forms use stable identity, inline validation, swipe-action alternatives
- [ ] Loading, empty, error, offline, and refresh states covered
- [ ] VoiceOver labels/traits, focus order, Reduce Motion/Transparency, and custom gesture alternatives verified
- [ ] Simulator/device screenshots and build/test commands recorded as evidence

