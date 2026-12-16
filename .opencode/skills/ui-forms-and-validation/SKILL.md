---
name: ui-forms-and-validation
description: Accessible form architecture and validation guidance covering labels and descriptions, input types and autocomplete, client and server validation, error summaries and field errors, inline and submit timing, async validation, pending and double-submit handling, recovery, specialized inputs, multi-step forms, unsaved changes, mobile keyboards, and security basics.
---

# UI Forms and Validation

Use this skill for any form, settings panel, checkout, authentication flow, wizard, or inline editing. Forms must be usable with keyboard, screen readers, touch, and flaky
networks, and must never trust client-side validation alone.

## Structure and semantics

- Use a real `<form>` with a submit button unless there is a specific reason not to. Pressing Enter in a single-line input should submit naturally.
- Every control has a visible, persistent `<label>` connected with `for`/`id` (or wrapping label). Placeholder text is never the label.
- Add help text and constraints via `aria-describedby`; keep descriptions short and associate them with the field.
- Group related controls with `<fieldset>` and `<legend>` (radio groups, checkboxes, address sections, dates).
- Mark required fields in visible text and programmatically; avoid using only an asterisk or color. If most fields are required, mark optional fields instead.
- Use semantic input types: `email`, `tel`, `url`, `number`, `search`, `date`, `password`, `file`, and appropriate `inputmode` and `autocomplete` tokens.
- Give icon-only buttons and inputs (search, clear, password reveal) accessible names and adequate hit targets.

## Input types, keyboards, and autocomplete

- Choose `type` and `inputmode` for the expected value:
  - email → `type="email" inputmode="email"`
  - phone → `type="tel" inputmode="tel"`
  - numeric codes/amounts → `inputmode="numeric"` or `decimal`, not always `type="number"` when spinners and scroll changes are harmful.
- Use current `autocomplete` tokens: `name`, `given-name`, `family-name`, `email`, `username`, `current-password`, `new-password`, `one-time-code`, `street-address`, `postal-code`,
  `cc-number`, `bday`, `organization`, etc.
- Avoid blocking paste in password, OTP, or confirmation fields. Allow password managers to detect fields with proper names, labels, and `new-password`.
- Keep initial values meaningful; do not silently prefill sensitive or wrong data.

## Validation model

- Validate on the client for fast feedback and on the server for trust. Always surface server errors on the matching field plus a form-level summary.
- Use native constraint validation where it fits the design, but ensure custom messages are accessible and consistent; do not mix native bubbles with custom errors in a confusing
  way.
- Error timing: validate an individual field on blur after the user has edited it, or immediately when fixing an error. Re-validate on change once a field has an error. Avoid
  showing errors while the user is still typing the first character of a valid value.
- On submit, validate all relevant fields, show errors, and move focus to:
  1. An error summary at the top of the form when it has multiple errors or when the first invalid field may be offscreen, with links to each field.
  2. Otherwise the first invalid field.
- Each field error message should be specific and actionable, e.g. "Enter a date in the past" rather than "Invalid input".
- Programmatic association: set `aria-invalid="true"` and connect the error text with `aria-describedby`. Do not rely on red border alone; add an icon or text.
- Keep the user's entered values after a failed submit; never clear the form.

## Error summary and field errors

```html
<div role="alert" tabindex="-1" id="form-errors" aria-labelledby="errors-title">
  <h2 id="errors-title">There are 2 problems with this form</h2>
  <ul>
    <li><a href="#email">Enter a valid email address</a></li>
    <li><a href="#password">Password must be at least 12 characters</a></li>
  </ul>
</div>
```

- Focus the summary container after failed submission and make each link focus its corresponding field.
- Keep server field error naming aligned with client error naming; map API error codes to field keys deliberately and handle unknown errors with a form-level fallback.
- For live re-validation after a field already shows an error, announce changes carefully; avoid chatty live regions on every keystroke.

## Async validation and debounce

- Use async checks (username availability, coupon, address lookup) as hints and as final server validation at submit.
- Debounce network checks (roughly 300–500ms) and cancel stale requests; ignore out-of-order responses.
- Show a subtle pending indicator next to the field and keep the submit path authoritative.
- Do not block typing; allow the user to continue editing while validation is pending.

## Submission, pending, and recovery

- Disable the submit button and/or show a busy state while submitting, and guard in the handler against double submission. Do not rely on disabled styling alone; give an accessible
  status message ("Saving…") and keep focus stable.
- Preserve entered data. On success, show a clear confirmation (inline, toast, or navigation) and move focus to the new heading or message if the page does not navigate.
- On failure, re-enable the form, show the error near the action or summary, and keep a retry path. Distinguish validation errors from network/server failures.
- For destructive actions or leaving with unsaved changes, prompt appropriately using project patterns. Avoid trapping users with aggressive beforeunload unless data loss is
  serious.
- For optimistic forms, reconcile server failure by restoring previous state and showing an error with retry.

## Specialized inputs

- Password: show/hide toggle with accessible label and state; allow paste; include requirements before typing, not only after failure; support password managers with
  `current-password`/`new-password`; avoid arbitrary complexity rules that block passphrases.
- OTP: use a single input or carefully managed group with `autocomplete="one-time-code"`, paste support covering the whole code, auto-advance only when reliable, and clear focus
  management. Do not rely on auto-submit alone; provide a button.
- Date: prefer a labeled native date input or accessible date picker; state the expected format and timezone when relevant; support typed entry and keyboard navigation.
- File: show selected file names, size/type constraints before upload, progress and cancel states, error recovery, and accessible drag-and-drop alternative.
- Combobox/select: use an accessible primitives library or native select with searchable listbox pattern; support keyboard arrows, Enter, Escape, and announced selected state.
- Checkboxes/radios: use native controls or fully accessible primitives with visible labels and large click targets.

## Multi-step forms and wizards

- Show progress (step count/title), let users move back without losing data, and validate per step plus at final submit.
- Keep step changes focus-managed: move focus to the step heading and announce the step change without stealing focus from active inputs.
- Persist state across steps; on server errors, map back to the right step and focus the relevant field.
- Avoid hidden validation surprises; tell users what information is needed early.

## Unsaved changes and navigation

- Warn before navigating away with unsaved changes when loss is likely; preserve drafts when local storage is safe and appropriate.
- Ensure back button/browser navigation does not silently destroy data in single-page wizards unless the design explicitly supports it.
- Never store secrets, tokens, or sensitive form data in client storage or logs.

## Security basics

- Treat all client validation as convenience only; enforce authorization and validation on the server.
- Keep framework escaping for output; never inject user input as raw HTML. If rendering rich text or markdown, sanitize with a vetted sanitizer.
- Do not log passwords, OTPs, payment data, or full sensitive payloads.
- Use project-standard CSRF protection for session-based cookie auth; use HTTPS and safe cookie flags; do not invent custom crypto or token schemes.
- Validate upload types/sizes on the server; do not trust file extensions.
- Avoid reflecting raw request parameters unescaped in error messages.

## Mobile and responsive behavior

- Single-column forms on small screens; full-width inputs with comfortable tap targets; labels above inputs to avoid zoom and truncation issues.
- Input font size at least 16px on mobile web where possible to prevent auto-zoom on focus.
- Keep submit actions visible and not hidden behind fixed bars or virtual keyboards; ensure error messages remain in view when focused.
- Buttons text should describe the action ("Create account", "Save changes"), not just "Submit".

## Testing checklist

- [ ] Submit empty, partially filled, and invalid forms; verify error summary, focus movement, `aria-invalid`, and described-by messages
- [ ] Submit succeeds with valid values; verify pending state, disabled guard, confirmation, and focus placement
- [ ] Server error for a field maps correctly and preserves values
- [ ] Tab/Shift+Tab, Enter, Escape, and screen reader announcements work
- [ ] Async checks debounce, cancel stale requests, and do not block typing
- [ ] Passwords/OTP/date/file/select inputs work with keyboard and paste
- [ ] Network failure, retry, and double-click/double-submit are safe
- [ ] Long labels, translated strings, and zoomed/mobile viewports hold layout
- [ ] No sensitive data in logs, storage, URLs, or test fixtures
- [ ] Untrusted output is escaped/sanitized; server validation and CSRF covered

