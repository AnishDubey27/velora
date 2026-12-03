-- Monitored Guest Mode: AI usage log, access blocklist, and read-only RLS safeguards

create table if not exists public.ai_usage_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  is_guest boolean not null,
  ip text,
  model text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_log_user_created_at
  on public.ai_usage_log (user_id, created_at);

create index if not exists idx_ai_usage_log_ip_created_at
  on public.ai_usage_log (ip, created_at);

create table if not exists public.access_blocklist (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('user', 'ip')),
  subject_value text not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint access_blocklist_subject_unique unique (subject_type, subject_value)
);

-- Enable RLS on both tables with NO policies for anon/authenticated
-- (owner manages them via Supabase Dashboard / SQL Editor or service_role only).
alter table public.ai_usage_log enable row level security;
alter table public.access_blocklist enable row level security;

revoke all on table public.ai_usage_log from anon, authenticated;
revoke all on table public.access_blocklist from anon, authenticated;

-- Defense-in-depth: block anonymous guest writes directly against Supabase user tables
do $$
begin
  if to_regclass('public.holdings') is not null then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'holdings' and policyname = 'Block guest insert on holdings'
    ) then
      create policy "Block guest insert on holdings"
        on public.holdings
        as restrictive
        for insert
        to authenticated
        with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'holdings' and policyname = 'Block guest update on holdings'
    ) then
      create policy "Block guest update on holdings"
        on public.holdings
        as restrictive
        for update
        to authenticated
        using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
        with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'holdings' and policyname = 'Block guest delete on holdings'
    ) then
      create policy "Block guest delete on holdings"
        on public.holdings
        as restrictive
        for delete
        to authenticated
        using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;
  end if;

  if to_regclass('public.watchlist') is not null then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'watchlist' and policyname = 'Block guest insert on watchlist'
    ) then
      create policy "Block guest insert on watchlist"
        on public.watchlist
        as restrictive
        for insert
        to authenticated
        with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'watchlist' and policyname = 'Block guest update on watchlist'
    ) then
      create policy "Block guest update on watchlist"
        on public.watchlist
        as restrictive
        for update
        to authenticated
        using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false)
        with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'watchlist' and policyname = 'Block guest delete on watchlist'
    ) then
      create policy "Block guest delete on watchlist"
        on public.watchlist
        as restrictive
        for delete
        to authenticated
        using (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);
    end if;
  end if;
end
$$;
