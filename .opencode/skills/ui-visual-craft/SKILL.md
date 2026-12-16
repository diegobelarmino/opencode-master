---
name: ui-visual-craft
description: Practical polish for UI components and screens covering hierarchy, typography, spacing rhythm, color contrast, depth, interaction states, anchored overlays, tooltip timing, transition choices, accessibility, and a design review checklist.
---

# UI Visual Craft

Use this skill when a page or component works functionally but needs to feel
considered: spacing, hierarchy, states, contrast, depth, and interaction feedback.

## Start from design intent

- Name the screen's single primary action and the user's likely scan path. If
  everything is emphasized, nothing is.
- Prefer one accent, one neutral ramp, and one radius family. Add tokens only
  when no existing semantic role fits.
- Match the project's existing tokens and component primitives before writing
  raw values or introducing a parallel system.

## Hierarchy and typography

- Build a short type scale (for example 12/14/16/20/24/32/40) and stick to it.
  Avoid near-duplicate sizes like 15px and 16px for peer text.
- Body text: line-height around 1.5–1.65. Headings: 1.1–1.3 with slightly
  tighter tracking as size grows.
- Keep body measure between roughly 45–75 characters. Cap line length on wide
  cards and empty states.
- Use weight and color before size to create hierarchy inside dense UI.
- Numbers that change or align in tables should use tabular figures; prices and
  counters should not wobble as values update.
- Avoid all-caps long labels. If used on short eyebrow text, add tracking and
  keep it rare.
- Use `text-wrap: balance` on headings and `text-wrap: pretty` on short copy;
  prevent widows in key marketing lines.

## Spacing rhythm

- Pick a 4px or 8px base and compose spacing from it. Replace one-off margins
  with a small set of gaps (4/8/12/16/24/32/48/64).
- Group by proximity: related elements closer, sections farther. Whitespace is
  the cheapest grouping device.
- Align edges consistently inside cards, forms, tables, and toolbars. Do not
  mix centered and left-aligned copy in the same block.
- Nested radii: inner radius should be outer radius minus padding for concentric
  corners.
- Hit targets: minimum ~40×40px, ideally 44×44px on touch surfaces.

## Color and contrast

- Map colors to semantic roles (surface, surface-muted, border, text,
  text-muted, accent, danger, success, warning). Use roles in components, not
  raw palette hex values.
- Check WCAG AA: 4.5:1 for normal text, 3:1 for large text and meaningful UI
  boundaries/icons.
- Do not rely on color alone for status; pair with icon, label, or pattern.
- Design dark mode deliberately: reduce pure-white text glare, raise surface
  separation with subtle borders/elevation, and verify shadows are not carrying
  meaning.
- Keep translucent surfaces legible over images and varied content; test against
  the busiest background.

## Borders, shadows, and depth

- Decide whether a surface is separated by border or elevation, not both by
  default. Use shadow for floating layers (menus, popovers, dialogs) and
  borders for inline structure.
- Use shadows with layered, soft falloff and low opacity. Harsh dark shadows look
  dated and break dark mode.
- Keep z-index on named scale layers; avoid arbitrary large numbers.

## Interaction states

- Define default, hover, active/pressed, focus-visible, disabled, loading,
  selected, invalid, empty, error, and success where applicable.
- Pressed state should feel like a small, immediate response (slight scale or
  translate, or color shift), not a bounce.
- Never remove outlines without a replacement. Focus-visible should use a 2px
  ring with offset and sufficient contrast against adjacent colors.
- Disabled controls need reduced emphasis and no pointer affordance; explain why
  when the reason is not obvious.
- Loading: preserve layout and communicate progress. Prefer inline spinners on
  the control for short actions, skeletons for content regions, and explicit
  retry for failures.
- Empty states: explain what would appear here, why it is empty, and the next
  action with a clear button or link.

## Overlays, popovers, and tooltips

- Anchored surfaces (popovers, menus, selects, tooltips) should visually
  originate from their trigger. Scale/translate from the trigger edge rather than
  the center.
- Keep tooltips short, non-interactive, and delayed slightly on hover; show
  immediately on keyboard focus. Dismiss on blur, Escape, or pointer leave.
- Menus and dialogs must support Escape, outside click where appropriate, focus
  containment for modals, and focus restoration to the trigger.
- Avoid layout shift when overlays open: reserve scrollbar space or apply scroll
  lock correctly.

## Motion choice at the component level

- Use CSS transitions for small state toggles (color, opacity, transform) and
  keyframes for staged or one-shot entrances.
- Animate transform and opacity only; avoid animating width, height, top, left,
  and avoid `transition: all`.
- Hover and press feedback should complete in roughly 120–220ms; exits slightly
  faster than entrances.
- Respect `prefers-reduced-motion`: remove movement transforms and keep brief
  opacity changes only.

## Micro-details that read as care

- Slight optical size/tracking adjustments for badge and button labels.
- Consistent icon stroke width and alignment with text baseline.
- Stable widths for toggling labels (for example "Save" to "Saving…").
- Subtle separators and focus rings inside dense toolbars; avoid double borders.
- Hover transitions must not trigger layout; hover on non-interactive containers
  should not imply clickability.
- Use `tabular-nums` in counters and aligned numeric columns.

## Accessibility essentials

- Semantic elements first: `button`, `a`, `label`, headings, lists, landmarks.
- Icon-only buttons require accessible names; toggles expose `aria-pressed` or
  `aria-checked`.
- Ensure keyboard-only reachability and visible focus across every interactive
  surface.
- Respect reduced motion, zoom up to 200%, and forced-colors/high-contrast modes
  where feasible.
- Do not hide essential content behind hover-only affordances.

## Review checklist

- [ ] One clear hierarchy, primary action, and spacing rhythm
- [ ] Type scale, leading, measure, and numeric alignment consistent
- [ ] Semantic color roles; AA contrast verified in light and dark
- [ ] Interaction states distinct; focus-visible present everywhere
- [ ] Overlays anchored, dismissible, and focus-managed
- [ ] Motion purposeful, composite-only, interruptible, reduced-motion safe
- [ ] Touch targets adequate; no hover-only critical actions; states designed
- [ ] Existing tokens and components reused; no parallel system added
