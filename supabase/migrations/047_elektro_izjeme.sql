-- =====================================================================
-- FINES - Production | 047: Elektro izjeme (Delovni plan → Elektro montaža)
--
-- Ročna izjema po šifri: ali je elektro delo naloga vezava (izračuna se iz plana montaže) ali delo na
-- zalogo (ročno na planu elektro). Brez zapisa velja pravilo: nalog na planu montaže ali z montažnim
-- normativom = vezava, sicer zaloga. Umik izjeme = visible false.
--
-- RLS: samo authenticated, brez DELETE. Pisanje samo z dostopom do strani Delovni plan (fp_ima_stran iz 033).
-- Zaženi PO 046. Idempotentno.
-- =====================================================================

begin;

create table if not exists public.fp_elektro_izjeme (
  id          bigint generated always as identity primary key,
  ident       text not null unique,
  vrsta       text not null check (vrsta in ('vezava', 'zaloga')),
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists fp_elektro_izjeme_updated_at on public.fp_elektro_izjeme;
create trigger fp_elektro_izjeme_updated_at before update on public.fp_elektro_izjeme
  for each row execute function public.fp_set_updated_at();

alter table public.fp_elektro_izjeme enable row level security;
drop policy if exists fp_elektro_izjeme_select on public.fp_elektro_izjeme;
drop policy if exists fp_elektro_izjeme_insert on public.fp_elektro_izjeme;
drop policy if exists fp_elektro_izjeme_update on public.fp_elektro_izjeme;
create policy fp_elektro_izjeme_select on public.fp_elektro_izjeme for select to authenticated using (true);
create policy fp_elektro_izjeme_insert on public.fp_elektro_izjeme for insert to authenticated
  with check (public.fp_ima_stran('/proizvodnja/zasedenost/plan'));
create policy fp_elektro_izjeme_update on public.fp_elektro_izjeme for update to authenticated
  using (public.fp_ima_stran('/proizvodnja/zasedenost/plan')) with check (public.fp_ima_stran('/proizvodnja/zasedenost/plan'));

revoke all on public.fp_elektro_izjeme from anon, public;
revoke delete, truncate, references, trigger on public.fp_elektro_izjeme from authenticated;
grant select, insert, update on public.fp_elektro_izjeme to authenticated;
revoke all on sequence public.fp_elektro_izjeme_id_seq from anon, public;
grant usage, select on sequence public.fp_elektro_izjeme_id_seq to authenticated;

commit;
