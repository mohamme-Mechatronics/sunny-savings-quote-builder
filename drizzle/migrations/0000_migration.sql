create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text, city text, last_message text,
  last_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_no text not null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text, phone text, city text, notes text,
  items jsonb not null default '[]'::jsonb,
  total numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_customer_id_idx on public.quotes(customer_id);
create index quotes_updated_at_idx on public.quotes(updated_at desc);
grant select, insert, update, delete on public.customers, public.quotes to anon, authenticated;
alter table public.customers enable row level security;
alter table public.quotes enable row level security;
create policy "shared app access" on public.customers for all to anon, authenticated using (true) with check (true);
create policy "shared app access" on public.quotes for all to anon, authenticated using (true) with check (true);