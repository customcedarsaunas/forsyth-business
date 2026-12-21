-- Apply only to the existing Forsyth project after verifying the intended app account.
-- Inbox rows are immutable to phone clients; the trusted importer owns INSERT.
begin;
create table public.supplier_expense_drafts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_key text not null check (length(request_key) between 1 and 512),
 payload jsonb not null,
 created_at timestamptz not null default now(),
 unique(user_id,request_key),
 check (jsonb_typeof(payload)='object'),
 check ((payload->>'documentKind' in ('invoice','receipt')) is true),
 check ((length(payload->>'vendor') between 1 and 250) is true),
 check ((jsonb_typeof(payload->'source')='object') is true),
 check ((length(payload->'source'->>'messageId') between 5 and 128) is true),
 check ((length(payload->'source'->>'mailbox') between 3 and 254) is true)
);
create index supplier_expense_drafts_owner_created_idx on public.supplier_expense_drafts(user_id,created_at desc);
alter table public.supplier_expense_drafts enable row level security;
revoke all on public.supplier_expense_drafts from public,anon,authenticated;
grant select on public.supplier_expense_drafts to authenticated;
grant select,insert on public.supplier_expense_drafts to service_role;
create policy supplier_expense_drafts_read_own on public.supplier_expense_drafts
 for select to authenticated using ((select auth.uid())=user_id);
commit;
