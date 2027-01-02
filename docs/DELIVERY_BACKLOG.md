# Forsyth Business — verified delivery backlog (2026-12-24)

Status legend: VERIFIED = automated test and/or device evidence; IMPLEMENTED UNVERIFIED = code exists but not end-to-end verified; OPEN = not established.

## P0 — reliable daily invoicing
- [ ] QA browser workflow green; update obsolete selectors only when UI confirms expected behavior. Keep smoke coverage for client, line item, payment plan, preview, save, reload, PDF, payment, company switch.
- [ ] iPhone acceptance: create/edit/save/reopen invoice and estimate; keyboard never obscures active input; navigation preserves changes.
- [ ] Validate invoice totals and GST/PST/exempt, tax-inclusive prices, agency disbursements, 5/10/15/20% markups, discounts, and reimbursement classification.
- [ ] Validate 35/35/30, 20/20/20/40, custom, deposit and monthly plans; mark individual instalments paid, record partials, prevent duplicate payments.
- [ ] Confirm PDF matches print preview including customer, logo, company, GST number, item tax, terms, notes, photos/receipts.
- [ ] Confirm backup/restore, no loss of existing local records, and invoice numbering stability.
- [ ] Confirm sending PDF by email/text/share, correct recipient/secondary email, account identity, and actual receipt before claiming delivered.
- [ ] Confirm issued/draft distinction and accurate outstanding balance; never infer external delivery.

## P1 — professional contractor workflow
- [ ] Clean Invoice Simple-style home/editor, small New + and Send arrow, bottom green Save/Done, accessible back navigation.
- [ ] Contractor-owned settings: two separate companies, address, phone, GST number, logos, payment instructions, defaults, terms, late-interest policy; independent private records for each beta tester.
- [ ] Contacts import must populate phone and all email fields; job/client selection must not erase data.
- [ ] Jobs linked to estimates, invoices, expenses, labour, mileage, receipts, photos, profit and follow-ups.
- [ ] Expenses and supplier receipts; review reconciliation, cash flow, bookkeeping exports, accountant-friendly records.
- [ ] Professional branded customer-facing previews; no customer-facing tracking disclosure; editable pre-send note and friendly/formal shortcuts.
- [ ] Test web, iPhone, Android and tablet layouts; accessibility and device keyboards.
- [ ] Free private contractor beta after reliability and privacy checks.

## P2 — integrations after daily reliability
- [ ] ChatGPT creates reviewed invoice/estimate drafts directly in the correct account; never sends without explicit approval.
- [ ] Supplier invoice email intake and price register; website inquiry -> lead/job.
- [ ] RBC/Plaid bank transaction imports and matching; QuickBooks integration with duplicate-income prevention.
- [ ] Optional credit-card payment provider, fees and reconciliation: deferred pending evaluation.
- [ ] App Store subscriptions/monetization: deferred.

## Explicit exclusions and constraints
- No signature field.
- Keep Custom Cedar Saunas and Forsyth Enterprises separate, with distinct branding and defaults.
- Never claim TestFlight reflects current code without a successful build and installed-build check.
- Expo free iOS quota blocked builds until Jan 1, 2027 unless billing changes.
- Do not use test data as live customer records; do not send client documents without approval.

## UI refinement — January 1 screenshot comparison
- Reduce oversized bold typography, row heights, card padding and corner radii across screens; retain accessible touch targets.
- Use regular-weight line item names and amounts; reserve bold for totals and section headings. Allow descriptions to wrap rather than truncate prematurely.
- Integrate compact Edit/Preview/History tabs into the header; keep swipe navigation.
- Consolidate subtotal, taxes, total, paid and balance into compact rows; show applicable tax rates and hide irrelevant zero-tax rows where appropriate.
- Reduce fixed footer footprint; retain green Save and persistent Send, with Delete accessible through a confirmed overflow action.
- Consolidate payment management and reduce redundant explanatory labels. Apply consistent density across the app, using Invoice Simple screenshots as a visual reference rather than copying branding.
