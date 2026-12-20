-- New, isolated invoice sharing records. No existing documents are modified.
create table public.invoice_view_links (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null check (char_length(document_id) between 1 and 200),
  brand_id text not null check (char_length(brand_id) between 1 and 100),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  first_opened_at timestamptz,
  revoked_at timestamptz
);
create index invoice_view_links_owner_brand_created_idx on public.invoice_view_links(user_id, brand_id, created_at desc);
alter table public.invoice_view_links enable row level security;
revoke all on public.invoice_view_links from public, anon, authenticated;
grant select on public.invoice_view_links to authenticated;
grant all on public.invoice_view_links to service_role;
create policy "Owner may read invoice link status" on public.invoice_view_links
  for select to authenticated using ((select auth.uid()) = user_id);

-- Only the Edge Function's privileged server-side client can access PDF files.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('invoice-view-pdfs', 'invoice-view-pdfs', false, 3145728, array['application/pdf']);
