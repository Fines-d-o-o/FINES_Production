-- =====================================================================
-- FINES - Production | 051: RAZVOJ → Analiza kosovnic → Napredek popravkov (dnevni posnetek)
--
-- fp_kos_napredek: ena vrstica na dan - stanje analize kosovnic s PRIVZETIMI filtri (aktivne kosovnice,
-- privzeta pravila, odprte ugotovitve brez »Ni napaka«), ne glede na filtre, ki jih ima uporabnik na strani.
-- Analiza se računa v brskalniku, zato posnetek zapiše stran Analiza kosovnic, ko so vsi podatki naloženi.
-- Dan določi baza (Europe/Ljubljana); zadnji zapis dneva velja (upsert v fp_kos_napredek_zapisi).
--   kosovnic      kosovnice z vsaj eno ugotovitvijo (številka »N kosovnic« na strani pri privzetih filtrih)
--   kos_napake    kosovnice z vsaj eno napako
--   ugotovitev / napake / opozorila / namigi   število ugotovitev
--   ni_napaka     ugotovitve, označene »Ni napaka«
--   aktivnih      vse aktivne kosovnice (osnova za delež)
--   po_skupinah   {skupina: {ugotovitev, kosovnic}}   po_pravilih   {koda: ugotovitev}
--   kosovnice     {sifra: [napake, opozorila, namigi]} - za »odpravljene / nove« med dvema dnevoma
--   uvoz_id / uvoz_cas   uvoz kosovnic iz ERP, na katerem je posnetek
--   verzija       verzija aplikacije (nova pravila analize premaknejo število brez popravkov)
--
-- RLS: samo authenticated, brez DELETE. Pisanje samo z dostopom do strani Analiza kosovnic
-- (fp_ima_stran iz 033). Zaženi PO 050. Idempotentno.
-- =====================================================================

begin;

create table if not exists public.fp_kos_napredek (
  id           bigint generated always as identity primary key,
  datum        date not null default ((now() at time zone 'Europe/Ljubljana')::date),
  kosovnic     integer not null,
  kos_napake   integer not null,
  ugotovitev   integer not null,
  napake       integer not null,
  opozorila    integer not null,
  namigi       integer not null,
  ni_napaka    integer not null default 0,
  aktivnih     integer not null default 0,
  po_skupinah  jsonb not null default '{}'::jsonb,
  po_pravilih  jsonb not null default '{}'::jsonb,
  kosovnice    jsonb not null default '{}'::jsonb,
  uvoz_id      bigint,
  uvoz_cas     timestamptz,
  verzija      text,
  avtor        text default (auth.jwt() ->> 'email'),
  visible      boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists fp_kos_napredek_datum on public.fp_kos_napredek (datum) where visible;

drop trigger if exists fp_kos_napredek_updated_at on public.fp_kos_napredek;
create trigger fp_kos_napredek_updated_at before update on public.fp_kos_napredek
  for each row execute function public.fp_set_updated_at();

alter table public.fp_kos_napredek enable row level security;
drop policy if exists fp_kos_napredek_select on public.fp_kos_napredek;
drop policy if exists fp_kos_napredek_insert on public.fp_kos_napredek;
drop policy if exists fp_kos_napredek_update on public.fp_kos_napredek;
create policy fp_kos_napredek_select on public.fp_kos_napredek for select to authenticated using (true);
create policy fp_kos_napredek_insert on public.fp_kos_napredek for insert to authenticated
  with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));
create policy fp_kos_napredek_update on public.fp_kos_napredek for update to authenticated
  using (public.fp_ima_stran('/razvoj/kosovnice/analiza')) with check (public.fp_ima_stran('/razvoj/kosovnice/analiza'));

revoke all on public.fp_kos_napredek from anon, public;
revoke delete, truncate, references, trigger on public.fp_kos_napredek from authenticated;
grant select, insert, update on public.fp_kos_napredek to authenticated;
revoke all on sequence public.fp_kos_napredek_id_seq from anon, public;
grant usage, select on sequence public.fp_kos_napredek_id_seq to authenticated;

-- Zapis posnetka za danes (dan po Ljubljani): nov ali prepiše današnjega, a ne s starejšega uvoza (takrat vrne
-- prazno vrstico). Security invoker - velja RLS zgoraj.
create or replace function public.fp_kos_napredek_zapisi(p jsonb)
returns public.fp_kos_napredek
language plpgsql
security invoker
set search_path = public
as $$
declare
  v public.fp_kos_napredek;
begin
  insert into public.fp_kos_napredek as t
    (kosovnic, kos_napake, ugotovitev, napake, opozorila, namigi, ni_napaka, aktivnih,
     po_skupinah, po_pravilih, kosovnice, uvoz_id, uvoz_cas, verzija)
  values
    ((p ->> 'kosovnic')::int, (p ->> 'kos_napake')::int, (p ->> 'ugotovitev')::int, (p ->> 'napake')::int,
     (p ->> 'opozorila')::int, (p ->> 'namigi')::int, coalesce((p ->> 'ni_napaka')::int, 0), coalesce((p ->> 'aktivnih')::int, 0),
     coalesce(p -> 'po_skupinah', '{}'::jsonb), coalesce(p -> 'po_pravilih', '{}'::jsonb), coalesce(p -> 'kosovnice', '{}'::jsonb),
     (p ->> 'uvoz_id')::bigint, (p ->> 'uvoz_cas')::timestamptz, p ->> 'verzija')
  on conflict (datum) where visible do update set
    kosovnic = excluded.kosovnic, kos_napake = excluded.kos_napake, ugotovitev = excluded.ugotovitev,
    napake = excluded.napake, opozorila = excluded.opozorila, namigi = excluded.namigi,
    ni_napaka = excluded.ni_napaka, aktivnih = excluded.aktivnih, po_skupinah = excluded.po_skupinah,
    po_pravilih = excluded.po_pravilih, kosovnice = excluded.kosovnice, uvoz_id = excluded.uvoz_id,
    uvoz_cas = excluded.uvoz_cas, verzija = excluded.verzija, avtor = coalesce(auth.jwt() ->> 'email', t.avtor)
  -- star zavihek (odprt pred novim uvozom) ne prepiše posnetka z novejšega uvoza
  where t.uvoz_id is null or excluded.uvoz_id is null or excluded.uvoz_id >= t.uvoz_id
  returning t.* into v;
  return v;
end $$;
revoke all on function public.fp_kos_napredek_zapisi(jsonb) from public, anon;
grant execute on function public.fp_kos_napredek_zapisi(jsonb) to authenticated;

commit;
