---
description: Design, build, refine, and visually QA a frontend interface or component across web/responsive, iOS, Android, React Native/Expo, or Flutter
agent: frontend-designer
subagent: true
---

Design, build, or refine the frontend work described here: $ARGUMENTS

1. Analyze the project: framework, platform scope (Web, responsive/adaptive,
   iOS, Android, React Native/Expo, Flutter), styling/theme stack, component
   library, existing screens/components, navigation, motion/testing setup, and
   relevant `AGENTS.md` rules. Load `frontend-design-engineering` and
   **`responsive-and-adaptive-design` always** (unless the user explicitly
   fixes a single device/surface; document that exception). Load the matching
   platform and craft skills:
   - Web craft: `web-ui-performance`, `ui-forms-and-validation`,
     `ui-navigation-and-ia`, `ui-feedback-and-toasts`, `ui-data-views`,
     `web-motion-implementation`.
   - iOS: `ios-interface-craft`, `ios-motion-and-transitions`,
     `swift-ui-patterns`.
   - Android: `android-interface-craft`, `android-motion-and-transitions`,
     `kotlin-compose-patterns`.
   - React Native/Expo: `react-native-expo-ui`.
   - Flutter: `flutter-ui-craft`.
   - Shared UI/motion/design: `ui-visual-craft`, `ui-motion-design`,
     `ui-motion-choreography`, `ui-motion-performance`, `ui-motion-review`,
     `ui-motion-audit`, `ui-gestures-and-mobile`,
     `ui-resilience-and-stability`, `ui-prototyping-and-library-choice`,
     `ui-design-terminology`.
   - Tooling/accessibility/design: `shadcn-ui`, `tailwind-css`,
     `playwright-visual-qa`, `ui-reference-replication`, `frontend-a11y`,
     `accessibility`, `design-system`.
2. Set the design direction and plan: purpose, hierarchy, typography, spacing,
   tokens, light/dark mode, states (loading/empty/error/disabled/partial),
   responsive/adaptive behavior across phone/tablet/desktop or compact/expanded
   windows, platform navigation/gesture/haptic conventions, and motion decisions
   (whether/why, property, curve/duration, interruptibility, reduced motion).
   Reuse existing tokens and components; avoid generic AI-slop patterns. If a
   visual reference is given, use `ui-reference-replication`; if direction is
   ambiguous, offer 2–3 options with `ui-prototyping-and-library-choice`.
3. Implement cleanly following project and platform conventions with minimal
   diffs. Apply the responsive skill throughout: mobile-first, container queries,
   fluid type/spacing, responsive images, safe areas/insets, virtual keyboard,
   adaptive navigation, small-screen forms/tables, touch vs hover, and no
   horizontal overflow. Use platform skills for native navigation, state,
   theming, accessibility, performance, and motion. Never render untrusted HTML;
   rely on framework escaping, sanitize untrusted markdown/HTML, validate
   URLs/input, and keep secrets out of client code.
4. Verify with real checks and QA: run build/typecheck/lint/tests and report
   observed results. Run the **responsive matrix** (`responsive-and-adaptive-design`)
   across narrow phone, tablet/medium, and desktop/expanded widths plus zoom or
   font scale and orientation, asserting no horizontal overflow. For web use
   `playwright-visual-qa` for mobile/tablet/desktop, light/dark, keyboard/focus,
   forms, console/network errors, reduced motion, and screenshots (pixel-diff
   with `ui-reference-replication` when a reference was supplied). For native
   and cross-platform use simulator/emulator/device where project tooling allows:
   verify VoiceOver/TalkBack, Dynamic Type/TalkBack font scale, Insets/SafeArea,
   back/predictive back, dark theme, and capture screenshots; state blocked
   tooling explicitly. Do not install packages, browsers, or emulator images
   without a plan and approval. Apply `web-ui-performance` checks for web pages
   and `web-motion-implementation`/platform motion checks for animated work.
5. Stress-test worst-case data (`ui-resilience-and-stability`) and responsive/
   mobile touch behavior (`ui-gestures-and-mobile`); run a strict motion review
   (`ui-motion-review`, `ui-motion-design`, `ui-motion-performance`,
   `ui-motion-audit` where relevant) and fix or remove motion that hurts
   usability. Check accessibility beyond automation (labels, semantics, keyboard/
   focus, screen reader, contrast).
6. Report platform scope, design decisions, changed files, motion decisions,
   commands and results, responsive matrix/screenshots, remaining issues, and
   routing suggestions for non-frontend follow-ups (backend to implementer,
   security to security-reviewer) through the orchestrator.
