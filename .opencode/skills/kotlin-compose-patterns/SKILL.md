---
name: kotlin-compose-patterns
description: Kotlin and Jetpack Compose engineering patterns for frontend work covering composable purity and side effects, LaunchedEffect, DisposableEffect, rememberUpdatedState, derivedStateOf, ViewModel and unidirectional data flow, immutable UI state, modularization, Lazy list keys and performance, stability caveats, coroutines and Flow lifecycle collection, loading and error modeling, previews, testing, and avoiding unnecessary recomposition.
---

# Kotlin Compose Patterns

Use this skill when building or reviewing Jetpack Compose frontend code. Focus on predictable state flow, pure composables, correct side-effect lifecycles, performant
lists/rebuilds, and testability. Follow the project's module layout, dependency injection, and existing architecture.

## Composable purity and side effects

- Composables should be idempotent and side-effect free when composing: no network calls, navigation, analytics, or state mutation directly in the body. A composable may be
  recomposed or skipped at any time.
- Use the right effect API for the right job:
  - `LaunchedEffect(key)` for suspending work tied to composition/keys (loading, collecting events, scheduling animations). It cancels and restarts when keys change and cancels on
    leaving composition.
  - `rememberCoroutineScope()` for launching work from event callbacks (clicks) that should be cancelled when the composable leaves composition.
  - `DisposableEffect(key)` for registering/unregistering listeners, callbacks, or observers with `onDispose`.
  - `SideEffect` for publishing Compose state to non-Compose code on every successful recomposition, with no coroutine suspension.
  - `rememberUpdatedState(value)` when a long-lived effect or callback should observe the latest lambda/value without restarting the effect.
  - `snapshotFlow { }` to convert snapshot state reads into a Flow inside an effect and `collectLatest`/`distinctUntilChanged` as needed.
- Never launch `GlobalScope` or unstructured long-lived coroutines from composables; tie work to composition or ViewModel lifecycle.
- Avoid `LaunchedEffect(Unit)` as a dumping ground for event handling; handle user events in callbacks and model/ViewModel functions.

```kotlin
@Composable
fun UserScreen(
    userId: String,
    viewModel: UserViewModel,
    onBack: () -> Unit,
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(userId) {
        viewModel.load(userId)
    }

    UserContent(state = state, onRetry = viewModel::retry, onBack = onBack)
}
```

## State ownership and unidirectional data flow

- Hoist state to the smallest common ancestor; screen-level state belongs in a ViewModel or state holder, UI-only transient state can stay local with `remember`/`rememberSaveable`.
- Model screens as immutable UI state plus intents/events: UI emits events to the ViewModel, ViewModel updates state, UI renders state. Avoid two-way mutable state passing between
  siblings.
- Use `data class` UI state with `val` properties and immutable collections where practical (`ImmutableList`/`kotlinx.collections.immutable` if the project uses it). Avoid exposing
  mutable collections or `MutableState` from ViewModels.
- Expose state from ViewModel as `StateFlow<UiState>` (or Compose `State` if the project convention prefers) and collect in UI with `collectAsStateWithLifecycle()`.
- Use a single `sealed interface`/sealed class for screen states when they are mutually exclusive (Loading, Empty, Content, Error) or an explicit data class with fields and flags
  when partial content is common. Keep error/loading modeling consistent with project conventions.
- One-off events (navigation, snackbars, share intents) need a deliberate strategy: channels/flows consumed with lifecycle awareness, or model them as state with IDs that the UI
  acknowledges. Avoid sending events through state booleans that can replay on configuration change.
- ViewModels should not hold `Context`, Activity, views, or Compose state; use application context only via proper injection if needed.
- Use dependency injection/constructor parameters matching the project; provide default/factory creation patterns already in use.

## Immutability, stability, and recomposition

- Prefer stable, immutable parameter types for composables: primitives, strings, immutable data classes, lambdas that are stable. Avoid passing `List`/`Map` backed by mutable
  implementations when annotating stability matters; use immutable collections or wrap as needed based on project lint/stability config.
- Lambdas created inline can cause instability/unstable captures; pass method references or stable remembered callbacks where profiling shows recomposition issues, not by default
  everywhere.
- Mark classes `@Immutable`/`@Stable` only when their contract truly holds; a wrong annotation hides real bugs. Review compiler stability reports when optimizing.
- Keep state reads local: pass only the values a composable uses, read `State`/`derivedStateOf` close to where used, and defer animated reads to `graphicsLayer`/draw lambdas.
- Use `derivedStateOf` when deriving from frequently changing state and the result changes less often (e.g., "has scrolled past threshold", filtered list from query). Don't use it
  for trivial one-to-one derivations.
- Remember expensive calculations/objects with `remember(keys) { ... }`, and clear them when inputs change. Avoid doing sorting/parsing/date formatting in composition without
  memoization.
- Avoid backwards writes and mutable shared state between composables; use callbacks and model events.

## Coroutines and Flow collection

- Lifecycle-aware collection: `collectAsStateWithLifecycle()` in UI, and `repeatOnLifecycle`/`flowWithLifecycle` in non-Compose collectors. Avoid collecting long-lived flows in
  view/composition without lifecycle awareness.
- Prefer cold flows/StateFlow and structured concurrency. Use `stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)` for derived state flows when appropriate.
- Use `Dispatchers.Main.immediate` for UI-originating ViewModel work? Follow project convention; inject dispatchers for testability and switch to IO/Default for blocking/CPU/heavy
  work.
- Handle cancellation cooperatively and avoid catching `CancellationException` without rethrowing. Use `runCatching` carefully — it catches cancellation too.
- Debounce/cancel stale requests for search/typeahead with `collectLatest` or cancellable jobs; ignore out-of-order results.
- Keep ViewModel jobs in `viewModelScope`; cancel manual jobs on new requests or teardown.

## Lists and lazy layouts

- Use stable `key` in `items`/`itemsIndexed` for `LazyColumn`/`LazyRow`/grids. Use `contentType` for heterogeneous item layouts to enable reuse.
- Keep item composables small and pass only needed fields; avoid capturing large objects or creating new lambdas in every row when it shows up in profiles.
- Avoid nesting a lazy list inside a vertically scrolling parent (or give the inner list bounded height with clear semantics). Prefer a single lazy list with multiple item types
  for complex feeds.
- Use `contentPadding` for system bar/inset clearance instead of spacers inside items; use `verticalArrangement = Arrangement.spacedBy(...)` for consistent gaps.
- Preserve scroll state with `rememberLazyListState` / `rememberSaveable` as appropriate; restore position when returning from detail if expected.
- For huge datasets combine paging/incremental loading with stable keys and placeholders. Avoid heavy measurement or `fillMaxHeight` inside lazy items where it causes extra passes.

## Modularization and package conventions

- Match existing project module boundaries and package naming; keep feature UI, domain/model, and data layers separate if that architecture already exists.
- In multi-module projects, keep Gradle dependencies directional and minimal: feature modules depend on shared core/design-system modules, not on other feature internals. Do not
  add modules/dependencies without approval.
- Share design tokens/theme/components from the established design-system module rather than duplicating colors, type, and buttons per feature.
- Group Compose code predictably (screen, components, state/model, previews, tests) and keep file sizes manageable.

## Previews and local iteration

- Provide `@Preview` composables for main states: loading, empty, content with representative and worst-case data (long text, large font scale), error/dark theme. Extract stateless
  content composables so previews need no ViewModel.
- Use `@PreviewParameter` providers or explicit state arguments; annotate `@Preview(uiMode = CONFIGURATION_UI_MODE_NIGHT_YES, fontScale = 1.5f)` variants where helpful.
- Keep previews free of network/database work; use fake state objects.
- Ensure previews compile for the project's tooling (Android Studio Compose previews) without including preview-only dependencies in production paths.

## Testing

- Unit-test ViewModels/state holders with Kotlin coroutine test utilities the project already uses (`kotlinx-coroutines-test`, `MainDispatcherRule` or equivalent). Test loading →
  content → error transitions, retry, cancellation, debounce, and immutable state emissions.
- Compose UI tests with `createComposeRule`/`createAndroidComposeRule`: assert on semantics (text, content description, state description, actions), not internal implementation
  details.
- Use `@get:Rule val composeRule = createComposeRule()` with stateless composables injected state/callbacks so UI tests are deterministic.
- Test lazy list scrolling and item content with `performScrollToNode`/node matchers; test accessibility by asserting semantics roles, descriptions, and custom actions.
- Avoid real network/database in UI tests; use fakes. Use test clocks for animations when needed.
- Run only project-supported Gradle test tasks (`./gradlew test`, connectedAndroidTest if configured) and report observed results.

## Checklist

- [ ] Composables are side-effect free in body; effects use the correct API and keys and cancel properly
- [ ] Screen state is immutable, hoisted appropriately, and collected with lifecycle awareness
- [ ] Events/navigation are modeled deliberately and don't replay unexpectedly
- [ ] Stability reviewed where relevant; expensive derivations remembered; state reads localized
- [ ] Coroutines are structured, cancellable, dispatcher-injected where testable, and avoid stale result races
- [ ] Lazy lists use stable keys/content types and avoid nesting/passing bloat
- [ ] Module/package boundaries and design-system reuse match project conventions
- [ ] Previews cover loading, empty, error, dark, and large-text states
- [ ] Unit and Compose UI tests cover state transitions, semantics, and edge cases
- [ ] Exact Gradle/test commands and results recorded as evidence

