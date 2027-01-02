# Creating drafts from ChatGPT

Use the user's connected Supabase tools to save to `public.assistant_drafts` in the Forsyth Business App project. Resolve the intended Supabase account from the user's identified app account; never guess an owner from a different service login. Write one immutable row with `user_id`, a stable `request_key`, and a JSON `payload` containing `customer`, `job` and `document`. The unique `(user_id, request_key)` makes a repeated request idempotent. Check the existing row before writing; do not overwrite a previously queued draft silently.

The document must have `status: draft`, `type: estimate` or `invoice`, a valid `brandId`, `date` (`YYYY-MM-DD`), `title`, and `items`. Each item supplies `description`, nonnegative numeric `qty`, `unitPrice`, optional `internalCost`, `unit`, optional `notes`, and `taxCode` (`GST`, `PST`, `GST_PST`, `EXEMPT`). Supply payment-plan percentages totaling 100 and an optional deposit percentage. Customer supplies `name` and optional email, phone, address, notes. Job supplies `name`, matching `brandId`, optional site/notes/budget. The phone generates local record IDs and a local document number. It reuses a unique exact-name client match without changing saved contact information.

Never claim a draft is in the installed app based only on database insertion. The app must be updated and signed into the owning account. Verify the phone shows the draft. Creating a draft does not authorize sending it. No customer delivery action is implemented by this inbox.

Runtime tests: `node tests/drafts.test.mjs` covers isolation, invalid-payload atomicity, duplicate delivery, preserved edits, existing clients and numbering. Database RLS and grants are checked separately. The public repository contains no account IDs, private queued drafts or customer data.

## Editing an existing draft (requires an updated installed app)

Apply `database/native_editable_documents.sql` before releasing the client. With the owner signed in, supported app versions publish a separate, per-device index of editable drafts and recent edit receipts to `public.native_editable_documents`. This is not a full backup. The index is owner-only; it is refreshed after local storage has saved and, while editing or a modal is open, publishing and inbox application pause. Do not edit the native backup or overwrite an already delivered inbox row.

1. Verify the owner account; select a fresh index row and exact `snapshot.documents[]` entry by local **document ID and number**, not by customer name alone. If multiple devices or multiple matching documents exist, resolve which one the user means. If the index is stale or absent, ask the user to open the updated, signed-in app. An older installed app cannot apply these edits.
2. Append one new immutable request to `assistant_drafts` with a unique stable request key and the following shape. Use the exact unchanged revision string from that device's snapshot, not a reconstructed version. Example values below are fictitious.

```json
{"operation":"edit_document","edit":{"deviceId":"device-example","documentId":"local-example","expectedRevision":"<exact snapshot revision>","patch":{"notes":"Revised scope","items":[{"id":"existing-line-id","description":"Decking","qty":1,"unit":"lot","unitPrice":150,"taxCode":"GST"},{"description":"New line","qty":2,"unit":"ea","unitPrice":10,"taxCode":"GST"}]}}}
```

Only `title`, `notes`, and complete `items` replacements are supported. Omit a field to preserve it; keep existing item IDs for lines that should be retained, supply numerical qty/price/internalCost, and omit the ID for a new line. Missing lines are removed only from that selected draft. The snapshot exposes editable quantities and rates as strings, including incomplete editor values. Do not edit issued, archived, signed, paid, monthly-plan or linked reimbursement documents by this mechanism. Never use this command to send, mark paid, renumber or delete a document. The local ID, number, job, customer, payment data, photos and unrelated editor state are preserved. If local content changed, the operation is rejected instead of overwriting phone edits.

3. Query that device's updated index and find the exact request ID in `snapshot.receipts`, checking `status: applied` and the updated document. A queue insert is not proof of delivery. A `rejected` receipt requires a fresh read and a new explicitly scoped request; do not retry the stale revision blindly. If the edit has not been acknowledged, report it as pending. The app does not create a second draft for an edit request.

Tests: `node --test tests/assistant-document-edits.test.mjs tests/assistant-drafts.test.mjs tests/drafts.test.mjs`. The new tests cover edits to phone-created and incomplete drafts, same number/ID, no duplicates, device/account isolation, stale updates, invalid changes, and protection of issued and linked accounting records.
