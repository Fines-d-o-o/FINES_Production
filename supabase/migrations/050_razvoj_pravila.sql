-- =====================================================================
-- FINES - Production | 050: RAZVOJ → Analiza kosovnic → "Popravi povsod" (pravila razvoja)
--
-- fp_kos_pravila: pravila, ki jih razvoj shrani iz ugotovitve (npr. vse peči Refresh 100 imajo 2× o-ring
-- 003-10016; del za HV-B ne sme biti v HV-C). Analiza jih preverja na vseh kosovnicah v obsegu (tudi novih
-- in osnutkih v Generiranju), dokler pravila ne izklopiš.
--   komponenta        ident komponente
--   tip               'kolicina' (mora biti kolicina) | 'ne_sme' (ne sme biti v kosovnici)
--   kolicina          pričakovana količina (tip kolicina)
--   obvezna           kosovnica brez komponente je tudi napaka (tip kolicina)
--   klasifikat        obseg: klasifikat kosovnic (NULL = vsi; 100 vključuje tudi 110/111)
--   oznake            obseg: vse oznake morajo biti v nazivu kosovnice (REFRESH, WT ...)
--   osnova            obseg: samo različice osnovne šifre (npr. 100-601)
--   samo_aktivne      obseg: samo aktivne kosovnice
--   zamenjava         pri 'ne_sme': s čim zamenjati (za seznam popravkov)
--   opomba            zakaj (obvezno), vir = kosovnica, iz katere je pravilo nastalo
-- Izklop = visible false. Avtor se zapiše v bazi (prijavljeni e-mail).
--
-- RLS: samo authenticated, brez DELETE. Pisanje samo z dostopom do strani Analiza kosovnic
-- (fp_ima_stran iz 033). Zaženi PO 049. Idempotentno.
-- =====================================================================

begin;

create table if not exists public.fp_kos_pravila (
  id                 bigint generated always as identity primary key,
  komponenta         text not null,
  komponenta_naziv   text,
  tip                text not null check (tip in ('kolicina', 'ne_sme')),
  kolicina           numeric check (tip <> 'kolicina' or kolicina is not null),
  obvezna            boolean not null default false,
  klasifikat         text,
  oznake             text[] not null default '{}',
  osnova             text,
  samo_aktivne       boolean not null default true,
  zamenjava          text,
  opomba             text not null check (length(trim(opomba)) > 0),
  vir                text,
  avtor              text default (auth.jwt() ->> 'email'),
  visible            boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists fp_kos_pravila_komponenta on public.fp_kos_pravila (komponenta) where visible;

create or replace function public.fp_kos_pravila_avtor()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then new.avtor := coalesce(auth.jwt() ->> 'email', new.avtor); end if;
  return new;
end $$;
revoke all on function public.fp_kos_pravila_avtor() from public, anon;

drop trigger if exists fp_kos_pravila_avtor on public.fp_kos_pravila;
create trigger fp_kos_pravila_avtor before insert on public.fp_kos_pravila
  for each row execute function public.fp_kos_pravila_avtor();

drop trigger if exists fp_kos_pravila_updated_at on public.fp_kos_pravila;
create trigger fp_kos_pravila_updated_at before update on public.fp_kos_pravila
  for each row execute function public.fp_set_updated_at();

alter table public.fp_kos_pravila enable row level security;
drop policy if exists fp_kos_pravila_select on public.fp_kos_pravila;
drop policy if exists fp_kos_pravila_insert on public.fp_kos_pravila;
drop policy if exists fp_kos_pravila_update on public.fp_kos_pravila;
create policy fp_kos_pravila_select on public.fp_kos_pravila for select to authenticated using (true);
create policy fp_kos_pravila_insert on public.fp_kos_pravila for insert to authenticated
  with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));
create policy fp_kos_pravila_update on public.fp_kos_pravila for update to authenticated
  using (public.fp_ima_stran('/razvoj/kosovnice/analiza')) with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));

revoke all on public.fp_kos_pravila from anon, public;
revoke delete, truncate, references, trigger on public.fp_kos_pravila from authenticated;
grant select, insert, update on public.fp_kos_pravila to authenticated;
revoke all on sequence public.fp_kos_pravila_id_seq from anon, public;
grant usage, select on sequence public.fp_kos_pravila_id_seq to authenticated;

commit;
