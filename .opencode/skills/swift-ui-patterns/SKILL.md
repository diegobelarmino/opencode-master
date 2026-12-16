---
name: swift-ui-patterns
description: Modern Swift and SwiftUI engineering patterns for frontend work covering value semantics, State, Binding, Observable, StateObject and Environment ownership, view decomposition, async and await with Task, MainActor and actors basics, navigation, previews, accessibility modifiers, image and media handling, performance with identity and ForEach, and testing with XCTest, Swift Testing, or snapshot tools already in the project.
---

# SwiftUI Patterns

Use this skill when implementing or reviewing frontend SwiftUI code. Keep the focus on UI architecture, state ownership, composition, concurrency safety at the view boundary, previews, and testability. Match the project's minimum iOS/macOS versions and
existing architecture rather than importing new patterns wholesale.

## Value semantics and view composition

- SwiftUI views are value types; keep them small, declarative, and free of hidden mutable state. Extract subviews when a body grows complex or a section needs its own state.
- Pass data down as plain values and callbacks/actions up. Avoid passing large reference graphs or view models into many tiny views when a simple value and closure suffice.
- Prefer small reusable components with explicit inputs over view extensions that depend on implicit environment state.
- Avoid building giant body expressions; split into computed properties or separate view structs. Helper methods that return `some View` are fine, but remember they still recompute with the parent.
- Keep formatting, sorting, and derived collections out of `body` when they are expensive; compute them in the model or cache them.

## State ownership and data flow

- Use the narrowest wrapper that fits ownership:
  - `@State` for local view-owned value state (toggles, text fields, expansion, sheet presentation).
  - `@Binding` to let a child read/write state owned by a parent.
  - `@Observable` (Observation framework on supported OS versions) for reference models observed by views. Use `@State` to own the model instance, and pass it directly or via `@Bindable` for bindings.
  - `@StateObject` / `@ObservedObject` for `ObservableObject` classes when using older OS targets or existing code.
  - `@Environment` for shared app-wide dependencies, theme, dismiss, and values from ancestors; define custom `EnvironmentKey` or `@Entry` default values on supported versions.
- Do not create a new model instance inside `body` or in a frequently recreated child initializer; create owned objects at the appropriate stable lifetime (for example in the owning view's `@State` initializer or app root).
- Keep state close to where it is used; lift it only when siblings need to share or persistence requires it.
- Ensure sources of truth are unique: avoid duplicating the same value in state and a model. Derive values instead.
- `@EnvironmentObject` requires the object to be injected above the view; missing injection crashes at runtime, so prefer `@Environment` with observable types on newer targets or ensure explicit injection.

## View decomposition and modifiers

- Build screens from layout, section, row, and control components; keep modifiers readable and ordered (layout → appearance → interaction → accessibility).
- Create reusable button styles, label styles, and view modifiers for repeated visual treatments instead of copy-pasting modifier chains.
- Use `Group`/`Section`/`LazyVStack`/`List` appropriately. Remember `List` brings system behavior (swipe actions, selection, performance) and custom cell chrome may require list row insets/backgrounds.
- Avoid `AnyView` in hot paths; it erases type identity and can hurt diffing and performance. Use generics, `@ViewBuilder`, or an enum-driven switch instead.
- Conditionals in `body` create different view identities. If subtle state loss happens when toggling branches, use consistent structure, `.opacity`, or explicit `.id` deliberately.

## Navigation and presentation

- Use `NavigationStack(path:)` with typed route enums or values for programmatic and deep-link navigation; keep route-to-view mapping central and testable.
- Prefer value-based `NavigationLink(value:)` and `navigationDestination(for:)` over implicit destination-driven navigation for complex flows.
- Present sheets, alerts, and confirmation dialogs with explicit `isPresented` or item bindings. Use `.sheet(item:)` for entity-based modals.
- Keep navigation state in a model or environment when multiple places trigger navigation; avoid scattered booleans that can conflict.
- Separate destinations from content so navigation can be previewed and tested independently.

## Async work, concurrency, and lifecycle

- Mark UI-updating code with `@MainActor` where appropriate; SwiftUI view bodies run on the main actor, but detached tasks and model methods may not.
- Use `.task` / `.task(id:)` for async work tied to view lifetime; it cancels automatically when the view disappears or the id changes. Avoid starting unstructured `Task {}` in `body` or `onAppear` unless cancellation is managed.
- Handle cancellation explicitly: `try Task.checkCancellation()` or check `Task.isCancelled` before applying stale results.
- Use structured concurrency (`async let`, task groups) for parallel work, and move heavy CPU or disk work off the main actor with actors or background tasks.
- Keep actors for shared mutable state that can be accessed concurrently; do not hop to background actors and mutate UI state directly.
- In `.task`, set loading/error state on the main actor and ignore results from cancelled or outdated work. For user-driven retries, create a fresh task and cancel the prior one if needed.
- Avoid `DispatchQueue.main.asyncAfter` for UI sequencing when async/await or `Task.sleep(for:)` with cancellation is clearer and safer.

```swift
@MainActor
@Observable
final class ProfileModel {
    enum State { case loading, loaded(Profile), failed(String) }
    var state: State = .loading

    func load(id: UUID) async {
        state = .loading
        do {
            let profile = try await service.fetchProfile(id: id)
            guard !Task.isCancelled else { return }
            state = .loaded(profile)
        } catch is CancellationError {
            return
        } catch {
            state = .failed("Could not load profile.")
        }
    }
}
```

## Images, media, and assets

- Use project asset catalogs and semantic image names; provide light/dark and scale variants where needed. Mark decorative images as hidden from accessibility and provide labels for meaningful images.
- For remote images, use the project's existing image loading component/cache (or `AsyncImage` for simple cases) and handle loading, failure, and placeholder states without layout jumps. Reserve aspect ratio or frame dimensions.
- Avoid loading full-resolution images into small thumbnails; downsize or use appropriate image variants. Cancel remote loads when views leave the screen.
- Use SF Symbols consistently and match weights to surrounding text; support variable symbol values only when helpful.
- Handle video/audio playback lifecycle (pause on disappear) and respect silent mode/user settings where appropriate.

## Accessibility modifiers

- Add `.accessibilityLabel`, `.accessibilityHint`, `.accessibilityValue`, and traits for custom controls. Prefer native controls first; they provide correct traits and behaviors.
- Hide decorative elements with `.accessibilityHidden(true)`. Combine children of complex rows with `.accessibilityElement(children: .combine)` when a single meaningful element is appropriate, and provide custom actions for row actions.
- Use `.accessibilityIdentifier` for stable UI test hooks without changing visible labels.
- Respect `@Environment(\.accessibilityReduceMotion)`, `\.dynamicTypeSize`, `\.accessibilityReduceTransparency`, and `\.colorSchemeContrast` in custom UI.
- Use `Button`/`Toggle`/`TextField` rather than tappable views with tap gestures so VoiceOver, keyboard, and switch control work. If a custom control is unavoidable, implement accessibility actions and adjustable value semantics.

## Performance and identity

- Avoid heavy computation in `body`; precompute model values, use lightweight formatting, and cache expensive derived data.
- Use stable, meaningful identifiers in `ForEach` (conform models to `Identifiable` with server IDs or stable UUIDs). Never use array index for mutable collections where inserts/removals/reordering occur, and avoid randomized IDs regenerated per render.
- Keep `List` row content lightweight; avoid many nested stacks and geometry readers per cell. Use lazy containers for long content but remember `LazyVStack` does not recycle like `List`/`UICollectionView`.
- Avoid redundant state updates in loops; batch model changes. `@Observable` tracks accessed properties per view, so isolate subviews when only part of a model changes frequently.
- Be cautious with `GeometryReader` inside scroll views and list rows; it can cause layout passes and sizing surprises. Prefer container-relative layout or `onGeometryChange` on newer targets if needed.
- Use Instruments/Time Profiler and SwiftUI debugging tools when diagnosing hangs or excessive body evaluations.

## Previews and testability

- Provide `#Preview` blocks with representative states: loading, empty, error, long text, dark mode, large Dynamic Type, and RTL when relevant. Inject protocols/mocks for services and use environment values for dependencies.
- Keep previews cheap; avoid real network calls and heavy work.
- Design models around pure transformation methods and injectable services so logic can be unit-tested without UI.
- Add accessibility previews with `.environment(\.dynamicTypeSize, .accessibility3)` and color scheme variants for quick checks.

## Testing

- Use the project's existing test framework: XCTest or Swift Testing. Do not add snapshot/UI test dependencies without approval.
- Unit-test state transitions, validation, formatting, routing/URL parsing, navigation path construction, and async error/cancellation paths with mock services.
- Test `@MainActor` models with async tests; use test clocks/suspension points where available instead of real sleeps.
- For UI tests, query by accessibility identifiers/labels, assert on user-visible outcomes (not internal state), and cover loading/error/success and navigation flows. Avoid brittle animations/waits; use expectations for elements.
- If the project already has snapshot tests, capture key states across light/dark and Dynamic Type sizes and review diffs rather than blindly updating snapshots.
- Run tests with the project's scheme (`xcodebuild test` or Xcode) and report exact commands and results actually observed.

## Checklist

- [ ] Views are small, value-driven, and free of hidden mutable state
- [ ] State ownership uses the narrowest wrapper and a single source of truth
- [ ] No model instances created in `body`; owned models have stable lifetime
- [ ] Navigation uses value/path-based routes and explicit presentation bindings
- [ ] Async work uses `.task`/structured concurrency with cancellation and MainActor UI updates
- [ ] Images/media handle loading, failure, dimensions, and accessibility labels
- [ ] Custom controls have labels, traits, actions, and respect accessibility environment settings
- [ ] `ForEach` uses stable IDs; body avoids heavy work and GeometryReader traps
- [ ] Previews cover loading/empty/error/dark/large-text and use injected fakes
- [ ] Tests cover state, validation, routing, error/cancellation, and UI flows with commands and results recorded

