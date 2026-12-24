# Next TestFlight build — release gate

## Current blockers
- Expo EAS free iOS build quota reached; reset expected 2027-01-01 unless plan changes.
- Browser smoke test is RED. Last checked run 51608134788 fails locating "Delivery & activity" after saving/opening invoice; inspect navigation and test assumptions before changing production UI.
- Keyboard avoidance and editor visual redesign have code commits but **no new device verification**.

## Before consuming another iOS build
- [ ] npm test passes (unit/integration).
- [ ] Expo web export succeeds.
- [ ] Playwright smoke test passes; capture screenshots for invoice editor, line editor, payment, preview, saved document.
- [ ] Check test locators against actual current navigation; verify real behavior instead of deleting assertions to get green.
- [ ] Confirm EAS credentials, app identifier, owner and production distribution settings; production EAS profile uses store distribution.
- [ ] Review iOS privacy permission text and check that required native plugins are configured.
- [ ] Check new layout at 393x852 and compact-screen viewport.
- [ ] Verify backup/restore round trip on isolated data, multi-company isolation and unchanged existing invoice IDs.
- [ ] Verify tax totals and partial payment invariants in automated tests.
- [ ] Confirm invoice preview and generated PDF content match.
- [ ] Make a release commit and record exact SHA for build.
- [ ] Build only after all non-device checks are green.

## First device test after build
- [ ] Confirm installed version/build and exact source commit.
- [ ] Tap last input of line item and notes; keyboard should leave caret and Save visible, page must scroll farther while typing.
- [ ] Enter numbers in bottom fields, change focus and dismiss keyboard; no covered input or lost content.
- [ ] Create, edit, save, close, reopen and send test invoice and estimate.
- [ ] Record partial and full payment; mark plan instalments paid; totals update correctly.
- [ ] Check PDF in iOS share sheet and mail recipient autofill.
- [ ] Switch brands and reopen existing documents.
- [ ] Test safe close behavior and confirm no red Discard button in editor.
- [ ] Report any regressions before inviting external beta testers.

Do not call this release ready solely because a build succeeds.
