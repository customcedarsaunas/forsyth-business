-- Lightweight live index of unsent, editable drafts, separate from full native backup.
-- Each device publishes its own records and receipts; no other account can read or write them.
create table if not exists public.native_editable_documents (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 1 and 200),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and coalesce(snapshot->>'version','') = '1'
    and coalesce(jsonb_typeof(snapshot->'documents'),'') = 'array'
    and coalesce(jsonb_typeof(snapshot->'receipts'),'') = 'array'
  ),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id)
);
alter table public.native_editable_documents enable row level security;
revoke all on public.native_editable_documents from public, anon, authenticated;
grant select, insert, update on public.native_editable_documents to authenticated;
create policy native_editable_documents_select_owner on public.native_editable_documents
  for select to authenticated using ((select auth.uid()) = user_id);
create policy native_editable_documents_insert_owner on public.native_editable_documents
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy native_editable_documents_update_owner on public.native_editable_documents
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
