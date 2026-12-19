-- CONTENT FACTORY — Supabase schema for SupabaseStore (packages/store/src/store.ts)
-- One generic record table keeps the store interface identical to the local adapter.

create table if not exists public.cf_records (
  collection text not null,
  id         text not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create index if not exists cf_records_collection_created on public.cf_records (collection, created_at desc);
create index if not exists cf_records_job_status on public.cf_records ((data->>'status')) where collection = 'jobs';

-- only the service role (server side: web API routes, worker, bot) touches this table
alter table public.cf_records enable row level security;

-- Atomically claim the oldest queued job (several workers can run safely).
create or replace function public.cf_claim_job(job_types text[] default null)
returns table (data jsonb)
language plpgsql
security definer
as $$
declare
  rec record;
begin
  select r.id into rec
  from public.cf_records r
  where r.collection = 'jobs'
    and r.data->>'status' = 'queued'
    and (job_types is null or r.data->>'type' = any(job_types))
  order by r.created_at asc
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.cf_records r
     set data = r.data || jsonb_build_object('status', 'running', 'startedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'updatedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
         updated_at = now()
   where r.collection = 'jobs' and r.id = rec.id
  returning r.data into data;
  return next;
end;
$$;
