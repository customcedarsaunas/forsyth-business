# Migration and accounting review

This branch extends the existing Forsyth Business app without posting any imported financial records. The two customer-facing brands remain under the same business record system; bank review spans both.

## Migration sequence

1. Export a full backup of the current app. Collect Invoice Simple CSV summaries plus original invoice PDFs and estimates. The recognized source format includes contact fields, combined tax, taxable subtotal, reported due and individual dated payment details. Preserve all source exports externally. Use the real sample headings and date formats to confirm the mapping.
2. Under Books → Import & reconciliation → Invoice history, select a CSV, confirm columns and preview. Recognized mixed-brand Invoice Simple exports can stay Unassigned until the owner assigns divisions; reimport preserves those assignments. Import only after reviewing the numbers. Existing native invoice numbers and conflicting summaries are never overwritten. History summaries are not live receivables. Reconcile each open legacy invoice with its original document and actual payments before transferring collections. Verify no duplicate issuance.
3. Import one CAD RBC account at a time, with the same nickname for every statement. Verify sign, date format, count, opening and closing balances against originals. Review possible one-to-one matches; do not classify refunds or transfers as revenue. Different occurrences of indistinguishable transactions in overlapping files require manual review. A successful balance calculation is not statement closure.
4. From Backup & Export, generate the accountant review CSV for the year or all dates. Each row is tagged as invoice, payment, expense, mileage, historical summary, or statement entry. Draft/void and personal expenses are visibly excluded. Missing dates remain reviewable. Never sum invoice, payment and raw bank amounts together. Original invoices and receipts must be retained.
5. Compare to QuickBooks opening balances, invoices, payments, receivables, expenses, GST/PST, bank and credit-card statements. Retain independent backups. Have the accountant confirm the cutoff and tax handling before ending accounting service.

## Not yet ready for canceling QuickBooks

- Live bank feed, QuickBooks opening balances/migration, verified chart of accounts and balanced journals.
- Transfers, owner contributions/draws, loans, credit-card payable, vendor credits, assets/depreciation, GST/PST adjustment and filing workflows.
- Full statement close/reopen and reconciliation history; audit log and period lock.
- Verified production backup/restore with real files, accountant-approved reporting, and native iPhone testing.
- Invoice Simple summaries alone cannot reconstruct line itemization, exact GST/PST split, or original PDFs. Dated payment details are preserved when supplied, separately from all posted payment records. Reported due is preserved independently of total less paid; credits and subtotal/tax discrepancies are flagged for review. No fabricated entries are created.

Tests: run `npm test`. Synthetic regression fixtures reproduce the real export structure. Customer exports are tested locally only and are not committed.
