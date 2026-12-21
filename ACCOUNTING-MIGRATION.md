# Migration and accounting review

This branch extends the existing Forsyth Business app without posting any imported financial records. The two customer-facing brands remain under the same business record system; bank review spans both.

## Migration sequence

1. Export a full backup of the current app. Collect Invoice Simple CSV summaries for each brand plus original invoice PDFs, estimates, client data and dated payment history. Preserve all source exports externally. Use the real sample headings and date formats to confirm the mapping.
2. Under Books → Import & reconciliation → Invoice history, switch to the appropriate brand, select a CSV, confirm columns and preview. Import only after reviewing the numbers. Existing native invoice numbers and conflicting summaries are never overwritten. History summaries are not live receivables. Reconcile each open legacy invoice with its original document and actual payments before transferring collections. Verify no duplicate issuance.
3. Import one CAD RBC account at a time, with the same nickname for every statement. Verify sign, date format, count, opening and closing balances against originals. Review possible one-to-one matches; do not classify refunds or transfers as revenue. Different occurrences of indistinguishable transactions in overlapping files require manual review. A successful balance calculation is not statement closure.
4. From Backup & Export, generate the accountant review CSV for the year or all dates. Each row is tagged as invoice, payment, expense, mileage, historical summary, or statement entry. Draft/void and personal expenses are visibly excluded. Missing dates remain reviewable. Never sum invoice, payment and raw bank amounts together. Original invoices and receipts must be retained.
5. Compare to QuickBooks opening balances, invoices, payments, receivables, expenses, GST/PST, bank and credit-card statements. Retain independent backups. Have the accountant confirm the cutoff and tax handling before ending accounting service.

## Not yet ready for canceling QuickBooks

- Live bank feed, QuickBooks opening balances/migration, verified chart of accounts and balanced journals.
- Transfers, owner contributions/draws, loans, credit-card payable, vendor credits, assets/depreciation, GST/PST adjustment and filing workflows.
- Full statement close/reopen and reconciliation history; audit log and period lock.
- Verified production backup/restore with real files, accountant-approved reporting, and native iPhone testing.
- Existing Invoice Simple summaries alone cannot reconstruct itemization, exact tax treatment, original PDFs, or actual payment dates. No fabricated entries are created.

Tests: run `npm test`. Test CSVs are synthetic, not a representation of a verified actual export.
