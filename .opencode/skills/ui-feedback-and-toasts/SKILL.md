---
name: ui-feedback-and-toasts
description: Designing coherent UI feedback systems with inline alerts, banners, toasts, and notifications, covering severity and copy, timing and dismissal, undo, stacking and mobile placement, accessible live regions, optimistic updates and rollback, pending and skeleton states, empty, success, and error states, library selection criteria, notification fatigue, and testing.
---

# UI Feedback and Toasts

Use this skill when adding confirmations, error messages, notifications, alerts, banners, toast systems, optimistic updates, or status states. Feedback should tell users what
happened, what they can do next, and never become noise.

## Choose the right feedback vehicle

| Situation | Prefer | Avoid |
| --- | --- | --- |
| Validation or action error tied to a field/control | Inline message next to the control | Toast that disappears before reading |
| Page-level context (outage, read-only mode, trial ending) | Persistent inline banner in page flow | Toast |
| Action completed with no undo or follow-up | Brief toast/status message or inline confirmation | Blocking modal |
| Action completed and can be undone | Toast with Undo action, or inline undo affordance | Silent change |
| Background job progressing | Inline status/progress near the affected item | Spinner detached from context |
| Critical destructive confirmation | Modal dialog with explicit choices | Toast alone |
| System-level notification | Project notification center if one exists | Stacking endless toasts |

- Prefer feedback near the cause or the affected object. Toasts are best for low-stakes, non-blocking confirmations and recoverable errors.
- Do not use a toast for information the user must read to continue.
- Keep a single feedback system per project; reuse existing primitives instead of adding another toast library.

## Severity and content

- Severities: informational, success, warning, error. Use color plus icon plus text label or phrasing; never color alone.
- Copy should be concise and specific: state what happened and the next step.
  - Good: "Changes saved." / "Could not save changes. Check your connection and try again."
  - Avoid: "Oops!", "Something went wrong" without context, or exposing raw stack traces/backend internals.
- Match tense and location: use "Saved" after completion, "Saving…" while pending, and label buttons with outcomes ("Delete project", "Keep project").
- For error messages from the server, map known codes to friendly text and log the technical detail safely without leaking sensitive information.

## Placement and layout

- Inline alerts belong in normal document flow near the affected content so they are not missed when scrolling and do not cover controls.
- Banners at page top should be part of layout, not fixed over navigation, unless intentionally dismissible and sticky; account for their height in sticky headers.
- Toast viewport: choose one corner consistently, with safe-area padding on mobile and spacing from floating buttons. On mobile, prefer top or bottom placement that avoids covering
  primary actions, keyboards, and safe areas; sometimes inline feedback is better than a toast.
- Stack messages without overlapping: cap visible toasts (for example 3), queue or collapse the rest, and avoid shifting layout underneath the pointer.
- Toasts must not block clicks outside their own bounds; keep pointer events scoped to the toast item, not a full-screen invisible overlay.

## Timing, dismissal, and undo

- Auto-dismiss only non-critical informational/success toasts. Give enough time to read (roughly 4–6 seconds for short messages, longer for messages with an action), and pause or
  avoid auto-dismiss on hover/focus when feasible.
- Errors that require attention should be dismissible but not auto-vanish, or should also appear inline near the source.
- Provide a visible close button with an accessible label. Do not rely on swipe or hover alone. Support Escape to dismiss the most recent toast when focus is within the toast
  region or as project conventions allow.
- Undo pattern: apply the change optimistically or complete it, show "Undone" capable toast with an explicit Undo button, keep it long enough to act, and reverse the change
  reliably if clicked. If undo is time-limited, make that clear; ensure server reconciliation does not resurrect deleted items.
- Do not auto-dismiss while an undo action is focused.

## Accessible announcements and live regions

- Polite status updates (saved, copied, uploaded, step completed) belong in a live region with `role="status"` or `aria-live="polite"`.
- Urgent errors that require immediate attention may use `role="alert"` / `aria-live="assertive"`, sparingly. Too many assertive announcements are disruptive.
- The live region container should exist in the DOM before content is injected, and be visually hidden (not `display: none`). For toast systems, the toast viewport often serves as
  the region; ensure each toast is announced once.
- Interactive toasts (with Undo/Close) need keyboard focusability in logical order. Decide whether to auto-focus the toast on error; generally avoid stealing focus for success
  messages. If focus is in a toast and it disappears, move focus to a sensible fallback (the trigger or main region).
- Icons are decorative (`aria-hidden`), while text conveys meaning.

## Optimistic UI, pending, and recovery

- Optimistic updates fit low-risk, reversible interactions (liking, toggling, reordering, adding a simple item). Render the optimistic state immediately, keep the previous state,
  and reconcile on server response.
- Show a subtle pending indication only if the request may take noticeable time; avoid flickering spinners for fast operations.
- On failure, roll back to the previous state or mark the item as failed with a retry/remove path, and announce the failure. Do not leave the UI claiming success.
- For destructive or financially significant actions, wait for server confirmation or require explicit confirmation.
- Prevent duplicate submissions and preserve user input on error.

## Pending, loading, empty, success, and error states

- Loading: use skeletons that match final layout for content areas, a spinner with accessible label for short unknown-duration actions, and progress bars with value for measurable
  operations. Avoid indefinite spinners without timeout/error handling.
- Empty states: explain what would appear here, why it is empty, and provide a primary action to create or recover; distinguish "no data yet" from "no results for this filter" with
  a clear-filters action.
- Error states: show what failed, keep partial data usable when possible, and provide retry and escape routes. Avoid blaming the user.
- Partial/offline states: indicate stale data, queued changes, or limited functionality without blocking unaffected features.
- Success states: confirm meaningful completion without over-celebrating minor interactions; keep the next action obvious.

## Notification fatigue

- Reserve toasts for events the user caused or needs to know about now. Suppress duplicate messages for repeated actions; coalesce bulk operations ("12 items moved" instead of 12
  toasts).
- Avoid showing success toasts for every trivial inline state change that is already obvious in the UI.
- Persist important notifications in a notification center/history if the product has one; do not make transient toasts the only record of a failure.
- Respect notification preferences and quiet modes where the product provides them.

## Library selection criteria

- First check the project's existing feedback primitives and whether they meet accessibility, dismissal, stacking, and styling needs.
- If a generic toast library is needed, evaluate: accessible live-region semantics, keyboard/focus behavior, pause on hover/focus, undo action support, stacking and queue limits,
  touch/swipe with button alternative, RTL and theming support, bundle cost, active maintenance, and compatibility with the project's React/framework version.
- Do not add a notification dependency for one static success banner; build a small accessible component with project tokens when scope is tiny.
- Avoid tying user-facing code to a library's internal DOM structure; wrap it in a small project-owned API.

## Testing checklist

- [ ] Feedback vehicle matches context; no toast used for blocking/critical instructions
- [ ] Severe states use icon + text, not color alone; copy is specific
- [ ] Toasts stack cleanly, are capped, don't block pointer events, and avoid mobile safe areas/keyboards
- [ ] Close button and Escape work; auto-dismiss pauses on hover/focus and gives enough time
- [ ] Undo works, reverses reliably, and handles focus and timeout
- [ ] Live regions announce once; assertive alerts are used sparingly
- [ ] Optimistic update success, failure, rollback, retry, and offline behavior verified
- [ ] Loading, empty, filtered-empty, error, partial, and success states covered
- [ ] Duplicate/bulk actions coalesce; notification fatigue considered
- [ ] Tests cover announcements, dismissal, focus restoration, timers, undo, and network failure paths

