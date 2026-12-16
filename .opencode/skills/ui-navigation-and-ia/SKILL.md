---
name: ui-navigation-and-ia
description: Application shell and navigation craft covering information architecture, sidebar, top bar, tabs, bottom navigation, breadcrumbs, active states, responsive collapse and drawers, command palettes, route transitions and focus management, skip links, deep links and back behavior, loading and error routes, keyboard shortcuts, and accessible landmarks.
---

# UI Navigation and Information Architecture

Use this skill when designing or building app shells, navigation menus, routing flows, tabs, sidebars, headers, or multi-page experiences. Navigation should make location,
available destinations, and the next action obvious.

## Information architecture first

- Start from the user's main jobs and nouns, not the backend data model. Group destinations into a small number of clear sections with recognizable labels.
- Limit top-level primary destinations; if the list keeps growing, consider progressive disclosure, grouping, or search/command palette.
- Label links with the destination or outcome ("Billing", "Invite teammate"), not vague verbs ("Manage", "Go"). Keep labels consistent between navigation, page title, and links.
- Decide hierarchy: global destinations, section navigation, page-level tabs, and contextual actions should not compete visually.
- Every page should answer: where am I, how did I get here, and where can I go next. Use a clear title, breadcrumbs when hierarchy is deep, and obvious back paths.

## Choosing the shell and navigation pattern

| Pattern | Use when | Watch out for |
| --- | --- | --- |
| Sidebar | Many app destinations, desktop productivity surfaces | Collapsing behavior, keyboard reach, long labels, small screens |
| Top bar | Marketing, content sites, simple apps | Crowding; move secondary items into menus |
| Tabs | Peer views within the same context | True URL/deep-link state, keyboard arrow behavior, not for primary app nav |
| Bottom nav | Mobile apps with 3–5 top destinations | Safe areas, labels, active state, not for overflow |
| Breadcrumbs | Deep hierarchy, file/detail drill-down | Not a replacement for primary nav; last item is current |
| Command palette | Power users and many destinations/actions | Discoverability, keyboard hints, accessible dialog, recent/suggested items |
| Drawer | Narrow screen navigation | Focus trap, Escape close, scroll lock, focus restoration |

- Keep one primary navigation system per viewport; avoid duplicating the same links in multiple competing bars without purpose.
- On web, use real links (`<a href>`) for navigation so open-in-new-tab, copy link, and browser back work. Use buttons only for in-place actions or client-side controls that are
  not destinations.

## Landmarks and structure

- Use semantic landmarks: `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`, with accessible names (`aria-label="Primary"`, `aria-label="Breadcrumb"`) when multiple landmarks of
  the same type exist.
- Exactly one `<main>` per page. Put the page `<h1>` inside the main content.
- Headings follow a logical order; do not use heading tags purely for styling.
- Provide a "Skip to main content" link as the first focusable element; make it visible on focus.
- Use lists for navigation menu structures (`<ul>`/`<li>`) or proper ARIA menuitem semantics if using a menu pattern; do not nest interactive controls inside interactive controls.

## Active, current, and expanded states

- Mark the current destination with `aria-current="page"` (or `"step"` / `"true"` as appropriate) and a visible non-color-only indicator (weight, bar, background with contrast).
- Mark active section/tab with `aria-selected`/`aria-current` matching the primitive's semantics. Do not use `aria-selected` on plain links outside a tablist.
- Disclosure buttons that expand navigation use `aria-expanded` and `aria-controls`; update state when opened.
- Mobile menu toggle has an accessible name that reflects state ("Open navigation" / "Close navigation") and is reachable by keyboard.
- Ensure nested nav sections indicate the current descendant when collapsed, or keep parent sections visibly active.

## Responsive navigation and collapse

- Always consider responsive behavior (see `responsive-and-adaptive-design`). Collapse desktop sidebar into a top bar plus drawer, a compact rail, or a bottom bar according to
  project patterns and available width.
- Do not use viewport-width JavaScript alone when CSS container queries or media queries can drive layout. If JS is required, keep SSR output stable to avoid hydration mismatch.
- When a drawer opens: move focus into it or to its close control, trap focus within while modal, close on Escape and backdrop activation, lock background scroll appropriately, and
  restore focus to the trigger.
- Preserve scroll position and open submenu state sensibly when resizing across breakpoints; avoid losing keyboard focus due to DOM reparenting.

## Breadcrumbs and page headers

- Breadcrumbs show hierarchy from root to current; the current page is text or a link with `aria-current="page"`, not a dead control.
- Use an ordered list (`<ol>`) with clear separators hidden from assistive tech.
- Page header includes title, concise description if helpful, and primary actions; keep actions consistent in placement across pages.
- For detail pages, provide a clear back path and preserve list state (filters, scroll, pagination) when returning.

## Tabs and segmented controls

- Use tabs to switch between peer panels in the same context; keep tab labels short and stable.
- Follow accessible tabs behavior: `role="tablist"`, `role="tab"`, `role="tabpanel"`, arrow-key navigation, Home/End, selected state announced, only active tab in the tab sequence.
- Reflect selected tab in the URL when users expect deep links or back/forward navigation; otherwise state can be local.
- Avoid using tabs for sequential steps or primary navigation with many items.
- Segmented controls are for compact single-choice filters/modes; give a visible label and do not hide important options in a tiny control.

## Command palette

- Open from a visible trigger plus the project's keyboard shortcut; show the shortcut in tooltips/menus so it is discoverable.
- Use a dialog primitive with a labeled search input, live results, keyboard navigation (Up/Down, Enter, Escape), and clear empty/no-results state.
- Group results meaningfully (pages, actions, recent items); show disabled or unavailable items with reasons if needed.
- Keep it optional: every command-palette action must also be reachable through normal UI for discoverability and touch users.
- Do not trigger destructive actions directly without confirmation.

## Route transitions, focus, and scroll

- On client-side navigation, move focus to the main heading or main container (or ensure the route change is announced). Do not leave focus on an old nav link that navigated away.
- Reset or preserve scroll intentionally: new pages start at top; back navigation restores prior scroll where the framework supports it.
- Announce route changes through the framework's document title update and, where appropriate, a single polite live region. Avoid duplicate announcements.
- Keep route transitions fast; avoid long exit animations that delay content. Respect reduced motion.
- Handle loading routes with layout-stable skeletons or pending indicators, and error routes with clear recovery (retry, go back, contact support) and accessible headings.
- For 404 and permission-denied states, explain what happened and offer next steps.

## Deep links, history, and back behavior

- Filters, tabs, pagination, search queries, and selected items that users may share or revisit should live in the URL (query params or route segments) where practical.
- Use replace vs push history intentionally: typing in search may replace, while opening a record pushes a new entry.
- Back should not cause surprising loops, modal flicker, or leave an open overlay state out of sync. Decide how overlays interact with history and implement consistently.
- Support direct loading of deep links, including refreshing and unauthenticated redirect-back flows.
- External links open normally unless the product intentionally handles them; use clear external-link affordances when opening new tabs.

## Keyboard shortcuts and discoverability

- Provide shortcuts for frequent actions and navigation; avoid hijacking browser and screen reader shortcuts.
- Show shortcuts in menus, tooltips, or a help overlay. Use platform-appropriate modifier hints when possible.
- Do not make a shortcut the only way to perform an action.
- Ensure focus-visible styles are always present and keyboard order matches visual order.

## Testing checklist

- [ ] Landmarks, headings, skip link, and accessible names are present
- [ ] Real links for destinations; back/forward, refresh, and deep links work
- [ ] Active/current states are announced and not color-only
- [ ] Mobile drawer/menu focus trap, Escape, scroll lock, and focus restore work
- [ ] Responsive navigation works at phone/tablet/desktop and with zoom
- [ ] Route changes move focus, update title, and announce appropriately
- [ ] Loading, empty, error, and 404 routes are usable and recoverable
- [ ] Tabs and command palette follow keyboard patterns and have empty states
- [ ] URL captures meaningful filters/tabs/pagination and list state is restored
- [ ] Keyboard shortcuts are discoverable, optional, and do not conflict

