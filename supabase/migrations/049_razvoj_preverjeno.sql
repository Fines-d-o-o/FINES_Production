-- =====================================================================
-- FINES - Production | 049: RAZVOJ → Analiza kosovnic → "Ni napaka" (preverjene ugotovitve)
--
-- fp_kos_preverjeno: ugotovitve, ki jih je razvoj preveril in so pravilne (npr. del za HV-B, ki se res
-- uporablja v HV-C). Takšna ugotovitev se v analizi ne prikaže več (filter »Ni napaka« jo pokaže).
--   kosovnica   šifra kosovnice; NULL = povsod (vse kosovnice s to komponento in tem pravilom)
--   koda        koda pravila (DRUZINA, SOR_KOLICINA ...)
--   komponenta  ident komponente ('' = ugotovitev brez komponente)
--   opomba      zakaj ni napaka (obvezno)
-- Razveljavitev = visible false. Avtor se zapiše v bazi (prijavljeni e-mail).
--
-- RLS: samo authenticated, brez DELETE. Pisanje samo z dostopom do strani Analiza kosovnic
-- (fp_ima_stran iz 033). Zaženi PO 048. Idempotentno.
-- =====================================================================

begin;

create table if not exists public.fp_kos_preverjeno (
  id          bigint generated always as identity primary key,
  kosovnica   text,
  koda        text not null,
  komponenta  text not null default '',
  opomba      text not null check (length(trim(opomba)) > 0),
  avtor       text default (auth.jwt() ->> 'email'),
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists fp_kos_preverjeno_kljuc on public.fp_kos_preverjeno (coalesce(kosovnica, '*'), koda, komponenta) where visible;

create or replace function public.fp_kos_preverjeno_avtor()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then new.avtor := coalesce(auth.jwt() ->> 'email', new.avtor); end if;
  return new;
end $$;
revoke all on function public.fp_kos_preverjeno_avtor() from public, anon;

drop trigger if exists fp_kos_preverjeno_avtor on public.fp_kos_preverjeno;
create trigger fp_kos_preverjeno_avtor before insert on public.fp_kos_preverjeno
  for each row execute function public.fp_kos_preverjeno_avtor();

drop trigger if exists fp_kos_preverjeno_updated_at on public.fp_kos_preverjeno;
create trigger fp_kos_preverjeno_updated_at before update on public.fp_kos_preverjeno
  for each row execute function public.fp_set_updated_at();

alter table public.fp_kos_preverjeno enable row level security;
drop policy if exists fp_kos_preverjeno_select on public.fp_kos_preverjeno;
drop policy if exists fp_kos_preverjeno_insert on public.fp_kos_preverjeno;
drop policy if exists fp_kos_preverjeno_update on public.fp_kos_preverjeno;
create policy fp_kos_preverjeno_select on public.fp_kos_preverjeno for select to authenticated using (true);
create policy fp_kos_preverjeno_insert on public.fp_kos_preverjeno for insert to authenticated
  with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));
create policy fp_kos_preverjeno_update on public.fp_kos_preverjeno for update to authenticated
  using (public.fp_ima_stran('/razvoj/kosovnice/analiza')) with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));

revoke all on public.fp_kos_preverjeno from anon, public;
revoke delete, truncate, references, trigger on public.fp_kos_preverjeno from authenticated;
grant select, insert, update on public.fp_kos_preverjeno to authenticated;
revoke all on sequence public.fp_kos_preverjeno_id_seq from anon, public;
grant usage, select on sequence public.fp_kos_preverjeno_id_seq to authenticated;

commit;
