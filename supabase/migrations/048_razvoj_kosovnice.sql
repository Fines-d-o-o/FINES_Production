-- =====================================================================
-- FINES - Production | 048: RAZVOJ → Kosovnice → Generiranje kosovnic
--
-- fp_kos_osnutki: osnutki novih kosovnic (kopija podobnega izdelka + zamenjave).
--   vsebina   jsonb - celotno drevo osnutka (vozli, izvor iz predloge, odločitve pri spremenjenih sestavih)
--   predloga  proizvodna šifra izdelka, iz katerega je kosovnica kopirana
--   uvoz_id   uvoz kosovnic (spl_kosovnice_uvozi), na katerem je osnutek narejen
--   avtor / uredil se zapišeta v bazi (prijavljeni e-mail).
--
-- Analiza kosovnic tabel ne potrebuje (samo pregled iz spl_kosovnice + spl_identi).
-- RLS: samo authenticated, brez DELETE (visible). Pisanje samo z dostopom do strani Generiranje kosovnic
-- (fp_ima_stran iz 033). Zaženi PO 047. Idempotentno.
-- =====================================================================

begin;

create table if not exists public.fp_kos_osnutki (
  id          bigint generated always as identity primary key,
  naziv       text not null,
  nova_sifra  text,
  predloga    text not null,
  uvoz_id     bigint references public.spl_kosovnice_uvozi(id),
  vsebina     jsonb not null,
  avtor       text default (auth.jwt() ->> 'email'),
  uredil      text default (auth.jwt() ->> 'email'),
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists fp_kos_osnutki_visible_idx on public.fp_kos_osnutki (updated_at desc) where visible;

create or replace function public.fp_kos_osnutki_uredil()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.uredil := coalesce(auth.jwt() ->> 'email', new.uredil);
  if tg_op = 'INSERT' then new.avtor := coalesce(auth.jwt() ->> 'email', new.avtor); end if;
  return new;
end $$;
revoke all on function public.fp_kos_osnutki_uredil() from public, anon;

drop trigger if exists fp_kos_osnutki_uredil on public.fp_kos_osnutki;
create trigger fp_kos_osnutki_uredil before insert or update on public.fp_kos_osnutki
  for each row execute function public.fp_kos_osnutki_uredil();

drop trigger if exists fp_kos_osnutki_updated_at on public.fp_kos_osnutki;
create trigger fp_kos_osnutki_updated_at before update on public.fp_kos_osnutki
  for each row execute function public.fp_set_updated_at();

alter table public.fp_kos_osnutki enable row level security;
drop policy if exists fp_kos_osnutki_select on public.fp_kos_osnutki;
drop policy if exists fp_kos_osnutki_insert on public.fp_kos_osnutki;
drop policy if exists fp_kos_osnutki_update on public.fp_kos_osnutki;
create policy fp_kos_osnutki_select on public.fp_kos_osnutki for select to authenticated
  using (public.fp_ima_stran('/razvoj/kosovnice/generiranje'));
create policy fp_kos_osnutki_insert on public.fp_kos_osnutki for insert to authenticated
  with check (public.fp_ima_stran('/razvoj/kosovnice/generiranje'));
create policy fp_kos_osnutki_update on public.fp_kos_osnutki for update to authenticated
  using (public.fp_ima_stran('/razvoj/kosovnice/generiranje'))
  with check (public.fp_ima_stran('/razvoj/kosovnice/generiranje'));

revoke all on public.fp_kos_osnutki from anon, public;
revoke delete, truncate, references, trigger on public.fp_kos_osnutki from authenticated;
grant select, insert, update on public.fp_kos_osnutki to authenticated;
revoke all on sequence public.fp_kos_osnutki_id_seq from anon, public;
grant usage, select on sequence public.fp_kos_osnutki_id_seq to authenticated;

commit;
