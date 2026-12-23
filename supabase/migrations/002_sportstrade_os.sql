-- SportsTrade OS Domain Schema (PostgreSQL / Supabase)
-- Synthetic Reference Platform: Valletta Athletic Imports Ltd [SYNTHETIC]

create table if not exists public.sportstrade_audit_log (
  seq integer primary key,
  timestamp_utc timestamptz not null,
  actor_role text not null,
  action text not null,
  entity_id text not null,
  payload_hash text not null,
  prev_hash text not null,
  entry_hash text not null unique
);

create table if not exists public.sportstrade_ledger_events (
  id text primary key,
  idempotency_key text not null unique,
  payload_hash text not null,
  event_type text not null,
  sku text not null,
  size text not null,
  color text not null,
  warehouse_bin text not null,
  quantity_delta integer not null,
  reserved_delta integer not null default 0,
  allocated_delta integer not null default 0,
  reference_id text not null,
  actor_role text not null,
  occurred_at_utc timestamptz not null
);

-- Enforce immutability via trigger: append-only ledger and audit log.
create or replace function public.sportstrade_block_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ST-1009 IMMUTABLE_LEDGER_VIOLATION: rows in % are append-only', tg_table_name;
end;
$$;

drop trigger if exists trg_audit_no_update on public.sportstrade_audit_log;
create trigger trg_audit_no_update
  before update or delete on public.sportstrade_audit_log
  for each row execute function public.sportstrade_block_mutation();

drop trigger if exists trg_ledger_no_update on public.sportstrade_ledger_events;
create trigger trg_ledger_no_update
  before update or delete on public.sportstrade_ledger_events
  for each row execute function public.sportstrade_block_mutation();
