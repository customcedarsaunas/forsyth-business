# Forsyth connected business system — staged rollout

This integration consolidates the current sales and browser-access branch with supplier expense review and file import already developed on main. It retains the original iOS listing, application ID and local storage key. No paid AI API or new account is required. ChatGPT is an external assistant, not an embedded autonomous agent.

## App features in this branch
- Existing invoice, estimate, payment, native/custom document preview, sharing, and accounting workflows remain available.
- The Expenses screen includes one supplier inbox with cloud intake and a Files fallback. Documents are review-only; the reviewed cost must match its source and be assigned to a business and optionally a job. The original remains in Gmail, and neither source posts to QuickBooks.
- Draft delivery walks all pages of the immutable owner-only inbox. Delivery is deduplicated; account switches cancel stale results; the displayed status is based on the real local workspace rather than a fabricated empty workspace. Financial records are not silently replaced or marked sent.
- Jobs can have a stage, next action, follow-up date and scheduled date. The combined Business overview presents up to five actions across brands in follow-up order. Dates are optional, and a blocked job requires a next action.
- Open issued invoice balance excludes drafts, voids and archived records. The overview distinguishes recorded cash received less recorded costs from profitability.

## Backend and safety
The existing Supabase project has an owner-only assistant drafts table and a native backup table. The supplier inbox migration is additive and must not overwrite existing records. Its authenticated role has SELECT only and its row policy requires the signed-in account. Do not embed privileged keys or write personal or financial information to this public repository.

No genuine supplier documents should enter the importer until the matching app sign-in account has been confirmed and its device receives a synthetic test. Keep the existing offline import fallback in place. Never infer that an invoice is paid or applicable taxes from an email's total alone.

## How ChatGPT can work with the app
1. Confirm the intended owner using the authenticated app account in the existing project, not a guessed Gmail or Apple identity.
2. For new invoices/estimates, queue an immutable draft using the established validated shape and stable request key in [ASSISTANT_DRAFTS.md](ASSISTANT_DRAFTS.md). The customer reviews and issues it in the app.
3. Verify delivery, not merely insertion. With owner-authorized automatic backup enabled, the latest native backup can be checked for a matching assistant draft receipt or document carrying the same owner and draft ID. A missing receipt means pending or unverified, never necessarily lost. Do not modify the backup JSON or use it to overwrite a phone workspace.
4. For read requests, retrieve only the relevant properties of the latest owner-scoped backup (e.g. job names/stages/next actions or invoice/payment data) and state its update time. A backup is a snapshot, not live two-way synchronization. Ask the owner to refresh the backup if current records are necessary.
5. For supplier bills, use the private review queue and source/attachment deduplication described in [SUPPLIER_INBOX.md](SUPPLIER_INBOX.md). Review precedes accounting. No automatic customer communication, bank payment, or QuickBooks posting.

## Release checks
Before shipping a signed build, verify actual native device identity and signed-in owner, run all data tests, test opening and saving an invoice, review a synthetic supplier invoice, verify the app sees an assistant draft once, confirm any backup is current, and test rollback/restore on spare device data. Avoid dispatching unnecessary TestFlight builds and preserve the installed app until the consolidated version is verified. Browser and native modes require separate UI verification.
 
Run from the repository:
```sh
node tests/data.test.mjs
node tests/drafts.test.mjs
node tests/assistant-drafts.test.mjs
node tests/supplier-expenses.test.mjs
node tests/sales-navigation.test.mjs
node tests/invoice-links.test.mjs
node tests/business-integration.test.mjs
```

Next: verify the installed device workflow, connect existing supplier-email intake after identity and device verification, then route website quote configurations into reviewable leads; later add job time logs and explicitly reviewed accounting synchronization.
