drop policy if exists "shared app access" on public.customers;
drop policy if exists "shared app access" on public.quotes;
revoke all on public.customers, public.quotes from anon, authenticated;