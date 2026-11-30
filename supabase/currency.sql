-- FolioQ: a currency for each portfolio.
--
-- Run this after supabase/setup.sql. Paste the whole file into the Supabase
-- SQL editor and run it. It is safe to run more than once.
--
-- What it changes (no table is added, nothing is dropped or rewritten):
--   portfolios.currency   the currency the portfolio is shown in, such as
--                         'SGD' or 'USD', for everyone who opens it. Null, as
--                         every existing portfolio stays, means it follows
--                         each viewer's own account setting, as before.
--
-- Amounts are still stored in US dollars; this only decides how they are
-- shown. The owner sets it under Edit portfolio. The existing access rules
-- (only the owner changes a portfolio; people it is shared with can read it)
-- cover the new column.

alter table public.portfolios
  add column if not exists currency text;

-- A three-letter code or nothing. Added separately so running the script twice is harmless.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolios_currency_check'
      and conrelid = 'public.portfolios'::regclass
  ) then
    alter table public.portfolios
      add constraint portfolios_currency_check
      check (currency is null or currency ~ '^[A-Z]{3}$');
  end if;
end;
$$;

comment on column public.portfolios.currency is
  'The currency this portfolio is shown in (ISO code, such as SGD). Null: each viewer''s account setting.';

-- Check: the column is there.
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'portfolios' and column_name = 'currency';
