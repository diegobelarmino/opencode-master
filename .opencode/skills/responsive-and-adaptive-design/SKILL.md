---
name: responsive-and-adaptive-design
description: Mandatory responsive and adaptive design workflow covering mobile-first layout, breakpoints and container queries, fluid type and spacing, grids, overflow, responsive images, safe areas, folds and tablets, input modalities, adaptive navigation, small-screen tables and forms, and test matrices.
---

# Responsive and Adaptive Design

Apply this skill to every UI task. Assume the interface will be opened on a narrow phone, a tablet, a desktop window, and resized or zoomed. Skip it only when the task explicitly
fixes a single device or surface, and state that assumption in the report.

## Ground rules

- Design mobile-first: write the base layout for narrow widths, then enhance with `min-width` breakpoints or container queries.
- Prefer intrinsic layout (`flex-wrap`, `grid`, `minmax`, `clamp`) over many hardcoded breakpoints. Breakpoints are for layout changes, not for scaling every value.
- Ensure the page never scrolls horizontally at any normal viewport width. Intentional horizontal scrollers must be contained and keyboard accessible.
- Verify with real rendered pages, not by reading CSS alone. Test at minimum 320px, 375px, 768px, 1024px, 1440px, and a 200% zoom state.

## Layout primitives

- Use CSS Grid for two-dimensional page and card layouts; use flexbox for one-dimensional rows and toolbars with wrapping.
- Prefer `minmax(0, 1fr)` and `min-width: 0` on flex/grid children to prevent long words and media from forcing overflow.
- Use logical properties (`padding-inline`, `margin-block`, `inset-inline`) so layouts adapt to writing direction.
- Avoid fixed pixel widths on containers; cap readable text with `max-width` in `ch` units.
- For reusable components (cards, panels, sidebars inside a shell), use container queries (`@container`) with `container-type: inline-size` so the component adapts to its parent,
  not the viewport.

```css
.layout {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 64rem) {
  .layout {
    grid-template-columns: minmax(0, 16rem) minmax(0, 1fr);
  }
}

.card-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
}
```

## Fluid type and spacing

- Use `clamp(min, preferred, max)` sparingly for display headings and section spacing; keep body text readable and avoid text that becomes too tiny on mobile.
- Keep a typography scale and spacing rhythm; fluid values should map to that scale, not create arbitrary one-off sizes.
- Set line lengths around 45–75 characters for prose; remove max-widths only on dense data views where wide tables are intentional.
- Respect user font-size settings: use `rem` for text and spacing, and test with increased browser font size.

## Responsive images and media

- Always set `width` and `height` or `aspect-ratio` to reserve space and avoid layout shift.
- Use `srcset` and `sizes` for content images; serve modern formats where the build pipeline supports them. Do not ship a desktop hero image to every phone.
- `loading="lazy"` for below-the-fold images; use eager loading and high priority for the largest above-the-fold image.
- For art direction (different crop or composition per breakpoint), use `<picture>` with `media` sources.
- Use `object-fit` and `object-position` to control cropping; test faces and product focus points at narrow aspect ratios.

## Overflow, wrapping, and long content

- Allow normal wrapping for headings and labels; use `text-wrap: balance` on short headings and `text-wrap: pretty` on short copy.
- Do not use `overflow: hidden` to hide layout bugs. Find the overflowing child.
- For URLs, IDs, and emails, use `overflow-wrap: anywhere` on the specific container or truncate with a title/tooltip and accessible full text.
- For tables too wide for a phone, decide between a scroll container with focus access, a card fallback, or hiding low-priority columns. Never let the page body scroll sideways.
- Check modals, popovers, dropdowns, and toasts for overlaying or overflowing at narrow heights and zoomed widths.

## Orientation, safe areas, and device features

- Test portrait and landscape on phones and tablets; avoid fixed heights that hide actions when the keyboard opens or the viewport shortens.
- Use `100svh`/`100dvh` thoughtfully for full-height layouts; avoid relying on a single viewport unit for critical controls.
- Honor safe areas with `env(safe-area-inset-*)` for fixed bottom bars, notch sides, and mobile sheets.
- Account for virtual keyboards: keep primary actions reachable, avoid `position: fixed` footers that cover focused inputs, and verify on real or emulated mobile viewports.
- Consider foldables, tablets, and split-screen windows; use available width and height rather than assuming a device class.

## Input modality and adaptation

- Do not rely on hover alone. Hover-only menus, tooltips, or reveal actions need a touch/focus equivalent.
- Use `@media (hover: hover)` and `(pointer: fine)` to enhance hover effects, not to hide required controls.
- Touch targets should be at least 40×40px, preferably 44×44px, with spacing between adjacent targets.
- Use `:focus-visible` consistently for keyboard and switch users; avoid focus styles that disappear on touch or keyboard.

## Adaptive navigation

- Narrow screens: prioritize a clear primary action, collapsible menu or drawer, and reachable bottom navigation when appropriate. Do not cram a desktop top bar into a hamburger
  with unreadable items.
- Medium screens: use a rail, compact sidebar, or two-column layout.
- Wide screens: use a persistent sidebar or top navigation with visible active state.
- Validate menus, drawers, and tabs with keyboard, focus order, Escape, and screen reader semantics.
- For immersive app shells, make the primary content scroll area explicit and keep header/footer semantics correct.

## Tables, forms, and dense data on small screens

- Forms: single column on narrow screens, inputs at full width, labels always visible, 16px minimum input font size on mobile web to avoid unwanted zoom, and appropriate
  `inputmode`/`type`/`autocomplete`.
- Tables: keep critical columns visible, use a card/list fallback under a component container query when appropriate, or allow contained horizontal scrolling with sticky first
  column if needed.
- Toolbars and filters: wrap or move secondary actions into a menu at narrow widths; keep the primary action obvious.
- Charts and dashboards: stack panels in priority order; never shrink axis labels below readable sizes.

## Testing matrix and commands

- Use Playwright or the project browser tooling across at least: mobile narrow (320/375), large phone/small tablet (414/768), tablet landscape (1024), desktop (1440), and 200%
  zoom.
- Check no horizontal overflow programmatically in each viewport:

```js
const overflow = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}))
expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1)
```

- Test keyboard-only at desktop and mobile viewport, touch emulation, portrait and landscape, and increased font size.
- Capture screenshots for visual review at key breakpoints and both themes.
- If a real device/emulator is part of the project, run the app there too; for native platforms follow the platform-specific skill.

## Checklist

- [ ] Mobile-first base styles with intentional enhancement at larger widths
- [ ] No horizontal page scroll at 320px through desktop or 200% zoom
- [ ] Reusable components adapt with container queries where suitable
- [ ] Images have dimensions, responsive sources, and sensible loading
- [ ] Fluid type stays readable and respects user font scaling
- [ ] Touch targets, hover alternatives, and focus-visible states verified
- [ ] Navigation adapts across phone, tablet, and desktop
- [ ] Tables, forms, modals, toolbars, and toasts usable on small screens
- [ ] Safe areas, virtual keyboard, and orientation checked
- [ ] Responsive matrix screenshots and overflow check recorded as evidence

