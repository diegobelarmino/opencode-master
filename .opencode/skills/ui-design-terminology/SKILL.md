---
name: ui-design-terminology
description: Compact glossary mapping vague UI and motion descriptions to precise terms with when to apply them, supporting clear specs, reviews, and implementation handoffs.
---

# UI Design Terminology

Use this glossary to turn vague descriptions ("make it pop", "smooth slide
thing", "the bouncy card") into precise UI and motion language for specs,
tickets, reviews, and implementation. Prefer concrete parameters over adjectives.

## Motion and interaction terms

| Term | Meaning | When to apply / notes |
| --- | --- | --- |
| Enter | How an element appears in the UI | Pair with origin (from trigger/edge), opacity/transform, and duration |
| Exit | How an element disappears | Keep faster and quieter than enter; ensure cleanup |
| Fade | Opacity-only transition | Use for subtle reveal/dismiss, overlays, content swaps |
| Crossfade | Two elements fade through each other | Use for view/content replacement where spatial continuity is not needed |
| Scale / pop | Transform scale from smaller/larger to 1 (or vice versa) | Use for anchored popovers, badges, pop-in feedback; keep subtle in UI |
| Slide | Translate along an axis | Specify direction, distance, and origin edge |
| Sheet / drawer | Edge-anchored panel, often draggable with snap points | Use for mobile secondary tasks, filters, details; support dismiss gestures and Escape |
| Dialog / modal | Centered blocking surface with backdrop | Use for focused decisions/forms; trap focus and restore on close |
| Popover | Anchored floating surface tied to a trigger | Use for menus, pickers, rich details; originate from trigger edge |
| Tooltip | Small non-interactive label on hover/focus | Keep short; delay on hover, immediate on keyboard focus; Escape/blur dismiss |
| Toast | Transient status notification, usually stacked | Use for non-blocking confirmation/errors; accessible live region, auto-dismiss rules |
| Morph | One element visually transforms into another across states | Use for state/identity continuity (chip to panel, card to detail) |
| Shared element | Element that persists/moves between views | Use in route or view transitions to preserve mental map |
| State swap | Content changes inside a fixed container | Specify crossfade vs directional transition |
| Stagger | Sequential delay applied per item in a group | Tiny per-item delay (~20–50ms), cap total delay, skip offscreen/reduced motion |
| Overlap | Starting the next motion before the previous ends | Use to avoid mechanical domino sequencing |
| Choreography | Coordinated multi-element sequence with a lead and followers | Use when several elements respond to one action |
| Spring | Physics-based motion defined by stiffness/damping/mass | Use for gestures, drag release, layout continuity; near-critical damping in UI |
| Easing / easing curve | Timing function for non-spring motion | Ease-out for entering, ease-in for exiting, in-out for on-screen movement |
| Cubic-bezier | Custom easing defined by four control values | Use when standard curves do not fit; avoid gratuitous extremes |
| Linear | Constant-rate easing | Reserve for continuous loops/marquees, not spatial moves |
| Keyframes | Multi-step defined timeline animation | Use for staged entrances and loops; avoid for rapidly toggled state |
| Transition | CSS interpolation between two property states | Default for interruptible state toggles; list properties explicitly |
| Layout animation | Animating an element between layout positions/sizes | Implement via transforms/FLIP; avoid width/height/top/left |
| FLIP | First, Last, Invert, Play transform technique | Use to animate list reflow/reorder cheaply |
| Interruptible | Motion that can be reversed/retargeted mid-flight | Required for toggles, overlays, gestures; never block input |
| Reduced motion | `prefers-reduced-motion: reduce` fallback behavior | Remove movement; allow brief opacity or instant state |
| Rubber-band | Diminishing resistance when dragging past a bound | Use for sheets, overscroll, draggable bounds; spring back on release |
| Momentum / decay | Continued motion after release derived from velocity | Use for swipe/fling scrolling/carousels; match platform feel |
| Snap point | Discrete resting positions for a sheet/carousel | Define named stops (closed/half/full); settle quickly |
| Parallax | Layers translating at different rates on scroll/pointer | Use sparingly and decoratively; disable under reduced motion |
| Scroll-linked | Animation progress tied to scroll position | Prefer native scroll-driven support; avoid janky JS handlers |
| Press feedback | Immediate visual response to active pointer/key press | Use subtle scale/brightness/translate; fast (~120–200ms) |
| Hover state | Visual response to pointer hover | Apply only where hover exists (`@media (hover: hover)`); not required for touch |
| Focus-visible | Keyboard/accessibility focus indicator | Always visible and high contrast; never remove without replacement |
| Focus ring | Styled outline around focused control | 2px ring, offset, tokenized color; verify against adjacent backgrounds |
| Loading state | Visual feedback for ongoing work | Preserve layout; inline spinner, skeleton, or progress; announce appropriately |
| Skeleton | Placeholder shaped like incoming content | Match final dimensions/typography to avoid layout shift |
| Empty state | UI shown when no data exists | Explain why and offer next action; distinguish first-use vs filtered-empty |
| Error state | UI for failed/invalid outcomes | Specific message, recovery action, preserve input, avoid leaking internals |
| Optimistic update | UI reflects expected result before server confirmation | Pair with rollback/error handling on failure |
| CLS | Cumulative Layout Shift, a metric of unexpected movement | Prevent via reserved dimensions, font metrics, stable async slots |
| Safe area | Device-inset region around notches/home indicators | Respect `env(safe-area-inset-*)` for fixed UI and sheets |
| Dynamic viewport | Viewport that changes with browser chrome/keyboard | Use `dvh`/`svh`; verify fixed actions stay visible |
| Pointer capture | Routing pointer events to an element during drag | Use with Pointer Events for reliable drag release outside bounds |
| `touch-action` | CSS property controlling browser touch gestures | Set deliberately (`none`, `pan-y`) so custom drags do not fight scroll |

## Interaction and state vocabulary

| Term | Meaning | When to apply |
| --- | --- | --- |
| Primary action | The main next step on a surface | One per view; distinct visual emphasis |
| Secondary / tertiary action | Supporting actions with lower emphasis | Use outline/text/ghost hierarchies consistently |
| Icon button | Button with only an icon | Requires accessible name; adequate hit target |
| Toggle / switch / checkbox | Binary state controls | Use correct semantics/ARIA; immediate or explicit feedback |
| Disclosure | Expand/collapse region (accordion/details) | Use appropriate button/aria-expanded; avoid motion blocking content |
| Command palette | Keyboard-driven searchable action launcher | Provide keyboard open shortcut, focus trap, Escape close |
| Wizard / stepper | Multi-step task flow | Show progress, validation, back/next, preserve input |
| Onboarding / empty state CTA | Guidance for first use | Keep focused; do not overload with multiple competing actions |
| Inline validation | Field-level error shown near input | Validate on blur/submit sensibly; avoid jarring layout shifts |
| Toast vs inline alert vs banner | Transient vs contextual vs persistent messaging | Match urgency/scope; avoid critical info only in transient toast |
| Optimistic UI | Immediate perceived response before confirmation | Provide failure recovery and avoid duplicate submissions |

## Quality adjectives translated

| Vague phrase | Precise ask |
| --- | --- |
| "Make it pop" | Increase contrast/hierarchy of the primary action; consider bold accent, scale, or whitespace rather than animation everywhere |
| "Make it smooth" | Use transform/opacity only, appropriate ease-out, ~150–240ms, interruptible |
| "Make it bouncy" | Spring with defined stiffness/damping; keep overshoot small in UI |
| "Make it snappy" | Short duration (~120–200ms), minimal distance, immediate response |
| "Make it feel native" | Platform-consistent touch targets, momentum scroll, no hover reliance, safe areas, responsive viewport |
| "Make it feel expensive" | Consistent spacing/type scale, restrained color, refined shadows/micro-states, stable layout—not gratuitous motion |
| "Make it less busy" | Remove decorative/high-frequency motion, reduce competing emphasis, simplify hierarchy |

## Using the glossary

- When writing a spec or review, include trigger, element, properties, values,
  duration/easing or spring parameters, interruption, and reduced-motion fallback.
- Prefer one precise term plus parameters over stacked adjectives.
- If a stakeholder uses a vague term, restate the mapped precise term and confirm.

## Checklist

- [ ] Vague descriptions translated to precise terms with parameters
- [ ] Motion specs include values, interruption, and reduced-motion behavior
- [ ] Interaction terms match actual accessibility semantics
- [ ] No undefined jargon hand-waved without concrete behavior
