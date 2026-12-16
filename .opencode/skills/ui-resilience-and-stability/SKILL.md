---
name: ui-resilience-and-stability
description: Stress-test UI with worst-case data, prevent layout shift and CLS, handle interruption flows, overflow and wrapping, and design robust loading, empty, error, and partial states in original practical guidance.
---

# UI Resilience and Stability

Use this skill to make interfaces hold up under hostile data, slow networks,
interrupted interactions, and real devices. A polished UI is one that does not
break when reality disagrees with the mockup.

## Worst-case data stress testing

Test components and pages with intentionally awkward data using a temporary
demo state or test fixture; remove it before finishing unless tests need it.

**Text edge cases:** very long single-token names, emails, URLs, IDs, and paths
with no spaces; very short strings and one-letter names; long labels in buttons,
tabs, chips, table headers, and form legends; mixed writing systems (non-Latin,
RTL, accents, CJK, emoji/emoji sequences, zero-width characters); missing/null
fields; empty string vs placeholder; very large/negative/decimal numbers,
currency, percentages, and localized dates/numbers; long multi-paragraph copy or
markdown if supported.

**Structural edge cases:** zero, one, a few, and huge lists (hundreds/
thousands); very wide tables and many columns; deeply nested tree/thread/menu
items; duplicate labels and many items with icons/statuses; missing/broken/
extreme-aspect/slow images; very long breadcrumbs, page titles, and modal
titles; simulated permission errors, partial data, stale data, and slow/failed
requests.

**Verify:** no horizontal page overflow; intentional wrap or truncation with a
discoverable full value; essential actions never hidden; buttons/controls keep
stable widths for toggling labels; lists scroll/paginate without freezing;
icons/avatars keep fixed sizes; missing values show styled placeholders rather
than raw "null"/"undefined"/"NaN" or broken-image icons; RTL mirrors properly
without clipped icons or reversed logic bugs.

## Layout shift and CLS prevention

Layout shifts happen when content appears and moves what the user is reading or
about to click. Fix causes instead of masking symptoms.

- **Fonts:** choose `font-display` intentionally; match fallback metrics (or use
  size-adjust/line-gap overrides) so fallback and web font occupy similar space;
  preload key fonts, avoid late-loaded weights, and test on slow networks.
- **Media and embeds:** always provide intrinsic width/height or `aspect-ratio`
  for images, video, iframes, canvases, and charts so space is reserved; use
  responsive images; give skeletons/placeholders the same dimensions as final
  media.
- **Async content:** reserve space for banners, alerts, tables, cards, or use
  stable min-heights; match skeleton layouts to real content typography; avoid
  inline validation/badges/tooltips that push nearby controls (reserve space or
  overlay); keep toggling label widths stable (e.g., "Save" to "Saving…"); do not
  inject banners above content after load unless space was reserved or the user
  initiated it, and avoid shifting a button right before a click; load images/
  ads/embeds into fixed-height slots; use scrollbar-gutter or equivalent to avoid
  horizontal reflow when overlays open or page height changes.
- **Measure:** use the Performance panel / Web Vitals tooling to observe CLS and
  screenshot shifts with cache disabled and throttled network; record shifted
  elements and fix the cause. Test routes on load, slow load, cache disabled, and
  after async updates.

## Interruption tests

Users click rapidly, press Escape, hit Back, change routes, and switch tabs
mid-action. Verify:

- Rapid repeated clicks do not double-submit, stack overlays/toasts, or leave
  duplicate spinners.
- Opening and closing a dialog/drawer/menu mid-animation reverses cleanly and
  leaves no stale overlay, scroll lock, or trapped focus.
- Escape closes the topmost dismissible layer and restores focus to its trigger.
- Back navigation and route changes cancel pending timers, requests, and
  animations and clean up listeners; no state updates on unmounted views.
- Returning to a background tab restores sensible state; submitting then leaving
  produces no ghost errors or unhandled promise noise.
- Cancellable requests/abort controllers prevent out-of-order responses from
  overwriting newer state.
- Gesture interruptions (pointercancel, blur, second pointer) reset safely.

## Overflow, wrapping, and truncation

- Decide per element whether text wraps, clamps, or truncates. Use
  `min-width: 0` on flex/grid children containing long text.
- Prefer wrapping or multi-line clamp where meaning matters; single-line ellipsis
  for dense metadata with a way to see the full value.
- Break unbreakable identifiers/URLs when necessary (`overflow-wrap: anywhere` or
  equivalent) or clip intentionally.
- Let flex/grid children shrink; avoid fixed widths that force horizontal scroll
  on narrow screens.
- For tables, choose responsive horizontal container scroll, stacked cards, or
  priority columns; keep headers accessible.
- Give code blocks, preformatted text, and JSON previews their own scroll rather
  than widening the page; constrain modals/popovers to the viewport with internal
  max-height scroll.

## Loading, empty, error, and partial states

Design every data view with all states before shipping:

- **Initial loading:** skeletons/placeholders sized like content; announce busy
  status appropriately.
- **Refetch/background loading:** subtle indicator that does not flash or shift
  layout; keep existing content usable.
- **Empty (first use):** explain what appears here and the primary action.
- **Empty (filtered/no results):** show active filters and a clear reset.
- **Error:** friendly, specific message; retry action; preserve user input; never
  expose raw stack traces or sensitive details.
- **Partial data:** render what is available, mark unavailable sections, and
  prevent misleading zeros for unknown values.
- **Success/disabled/offline:** confirm completion clearly, explain limitations,
  and recover gracefully.
- Ensure each state is reachable in tests/stories where supported and verify long
  text in messages too.

## Verification checklist

- [ ] Long/unbreakable strings, RTL/non-Latin/emoji, missing fields tested
- [ ] Zero/one/many items, huge lists, wide tables tested
- [ ] No horizontal overflow; intentional wrap/truncate behavior
- [ ] Toggling labels/actions have stable dimensions
- [ ] Fonts/media reserve space; skeletons match final content
- [ ] Async regions and late banners do not shift content/controls
- [ ] CLS observed with cache disabled/throttled network; causes fixed
- [ ] Rapid clicks, Escape/back, route changes, cancellation verified
- [ ] Loading/empty/filtered-empty/error/partial/success states designed
- [ ] Error states preserve input and avoid leaking internals
