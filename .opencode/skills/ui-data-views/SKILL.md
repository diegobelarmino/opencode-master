---
name: ui-data-views
description: Craft and engineering guidance for tables, lists, dashboards, cards, and charts, covering density and readability, sticky headers, sorting, filtering, pagination, virtualization, responsive card fallback, numeric alignment, truncation, empty, loading, error, and partial states, selection and bulk actions, export notes, accessible charts, large-data performance, and URL state.
---

# UI Data Views

Use this skill for tables, list views, dashboards, cards, feed layouts, charts, and analytics surfaces. Optimize first for scanning, comparison, and quick actions; decorate second.

## Tables and lists: structure and readability

- Use real `<table>` semantics for tabular data: `<caption>` or labeled heading, `<thead>`, `<tbody>`, `<th scope="col"/"row">`. Do not build tables from divs unless an accessible
  grid pattern is truly required.
- Choose density based on context: compact rows for expert/admin tools, relaxed rows for customer-facing lists. Keep row height and padding consistent.
- Align numbers right, text left, and booleans/icons consistently. Use `font-variant-numeric: tabular-nums` on numeric columns, counters, and IDs that align vertically.
- Keep identifiers, dates, and currencies in predictable formats; show timezone or relative time with a tooltip/exact value where ambiguity matters.
- Make primary row text clearly scannable; de-emphasize secondary metadata with size/color, not low contrast below accessible limits.
- Provide visible row/column boundaries or generous spacing; avoid both heavy borders and ambiguous floating values.

## Sticky headers, frozen columns, and scrolling

- For long tables, keep the header visible with `position: sticky` and a solid or sufficiently opaque background so scrolling rows do not bleed through.
- If freezing the first column on narrow screens, verify sticky offsets, z-index layering, focus visibility, and that screen readers still associate headers correctly (use `scope`
  and consider visually hidden labels).
- Wrap wide tables in a scroll container with `tabindex="0"` and an accessible label so keyboard users can scroll horizontally. Never force the whole page to scroll sideways.
- Ensure horizontally scrolling containers show a visible scrollbar or affordance and do not trap vertical scrolling.

## Sorting, filtering, and pagination

- Sortable headers are buttons inside `<th>` with `aria-sort` on the column header (`ascending`, `descending`, `none`); show a clear direction indicator.
- Keep sort state in the URL (and/or server query) when users share or reload filtered views. Default sorts should be predictable and documented in the UI.
- Filter controls should be clearly labeled, applied predictably, and show active filters as removable chips or a clear summary. Always provide "Clear filters".
- Distinguish no-data-at-all from no-results-for-filters; the latter needs a clear reset path.
- Pagination: use pagination, "Load more", or infinite scroll according to the task. Preserve filter/sort and scroll position when returning from a detail view. Announce result
  count changes in a polite live region when filtered or paged.
- For client-side sorting/filtering of large datasets, debounce inputs and avoid blocking the main thread; prefer server-side querying when data is big.
- Show loading feedback that does not collapse the table height: keep existing rows with a subtle busy state, or use matching skeleton rows.

## Virtualization and large data

- Use virtualization only when measured row counts or rendering cost justify it. Keep row keys stable and avoid index-only keys for reorderable/filterable data.
- Virtualized tables complicate sticky headers, variable row heights, find-in-page, and screen reader table semantics. Prefer pagination for admin tables unless continuous
  scrolling is essential.
- For long lists: use `content-visibility` carefully or a virtualization library already present in the project; test keyboard navigation and scroll restoration.
- Keep row rendering cheap: memoize expensive cells, avoid heavy per-row subscriptions, debounce live filters, and format dates/numbers with cached formatters.
- Do not load all rows just to count them; use server-provided totals.

## Responsive behavior and card fallback

- Plan for narrow screens (see `responsive-and-adaptive-design`). Options: contained horizontal scroll with priority columns, hiding low-priority columns, or transforming rows into
  stacked cards.
- Card fallback should preserve the primary identifier, key metrics, status, and available actions. Use definition-style label/value pairs so cards remain understandable without
  column headers.
- Keep row actions reachable with touch targets and keyboard; a trailing overflow menu needs an accessible label and keyboard dismissal.
- Dashboard cards and grids should reflow using intrinsic grid sizing; keep a clear reading order and avoid giant cards on wide screens that stretch sparse content excessively.
- Define what expands/collapses on cards: do not hide crucial controls behind hover.

## Truncation, tooltips, and overflow

- Truncate single-line labels with ellipsis only when the full value can be accessed another way: tooltip, detail view, or accessible full text. Avoid truncating the only
  identifier needed to distinguish rows.
- Multi-line clamping is acceptable for descriptions if full text is available on focus/expand.
- Do not rely on `title` alone for critical info on touch devices; use an accessible tooltip/popover primitive or show the full text in detail.
- Reserve space for status badges, action menus, and loading placeholders so row heights do not jump.

## Selection and bulk actions

- When rows are selectable, use checkbox semantics with an accessible label that identifies the row ("Select order 1234"), and a header checkbox with indeterminate state for
  partial selection.
- Show a bulk action bar when selection > 0, state the selected count, and provide a clear way to clear selection.
- Confirm destructive bulk actions and explain scope ("Delete 12 invoices"). Keep the list updated or optimistically update with rollback on failure.
- Ensure selection works with keyboard and screen readers; don't rely on shift-click only.
- Handle selection across pagination/filters explicitly: either clear when filters change or show a clear "select all matching" affordance.

## Charts and data visualization

- Start with the question the chart answers. Choose the simplest chart type: bars for comparison, lines for trends over time, pie/donut only for a few parts of a whole, and tables
  for precise values.
- Use accessible color palettes with sufficient contrast; never rely on color alone to distinguish series. Add patterns, direct labels, shapes, or text.
- Provide a title, described purpose, axis labels, units, and legends when more than one series exists. Format axes cleanly; avoid misleading truncated axes without context.
- Provide an accessible alternative: a data table, textual summary, or list of values. Include `role="img"` with a descriptive label on decorative SVGs or mark chart containers up
  with accessible descriptions.
- Tooltips and hover details need keyboard focus equivalents or the data table fallback; never hide crucial values behind hover only.
- Format numbers with locale-aware formatting and consistent precision. Show empty, no-data, single-point, loading, and error states inside the chart container without collapsing
  layout.
- Animate chart transitions subtly and honor reduced motion; avoid replaying animations on every resize.

## Empty, loading, error, and partial states

- Loading: skeleton rows/cards matching final dimensions, or preserved layout with a busy indicator. Avoid layout jump when data arrives.
- Empty: explain what populates the view and give the primary action to create, import, or connect data.
- Filtered empty: show active filters and a clear reset action.
- Error: keep navigation and filters usable, provide retry, and avoid exposing raw backend errors. For partial errors (one widget failed), isolate the failed widget with its own
  message.
- Refreshing stale data: indicate last updated time or a subtle refreshing state rather than blanking existing content.

## Export and data formatting

- CSV/export actions should export the current filtered/sorted dataset or make the scope explicit. Protect against spreadsheet formula injection by escaping cells that begin with
  =, +, -, or @ when exporting user-controlled data.
- Keep filename, timezone, date format, and locale consistent; show a pending and success/failure state for exports, especially large ones.
- Avoid exporting sensitive columns by default; respect permissions and log exports where required by product rules.

## URL state and shareability

- Persist meaningful view state in the URL: sort, filters, pagination/page, search query, selected tab, and search context.
- Use stable query param names, avoid leaking sensitive values in URLs, and support deep links on initial load.
- When navigating back from a detail view, restore list state and scroll position where the framework supports it.
- Keep URL updates out of rapid keystrokes (debounce or replace) to avoid noisy history entries.

## Testing checklist

- [ ] Table semantics, captions, header scopes, and row labels verified
- [ ] Sorting exposes `aria-sort`; filter state visible, removable, and in URL
- [ ] Pagination/loading keeps layout stable and announces result updates
- [ ] Empty, filtered-empty, loading, error, partial, and stale states covered
- [ ] Numeric alignment/tabular figures, truncation access, and long text tested
- [ ] Narrow viewport card fallback/scroll container works without page overflow
- [ ] Selection, bulk actions, confirmation, and failure rollback work by keyboard
- [ ] Charts have accessible alternatives, legends/labels, and non-color cues
- [ ] Large datasets are paginated/virtualized appropriately with stable keys
- [ ] CSV export escapes formula-like cells and handles large exports

