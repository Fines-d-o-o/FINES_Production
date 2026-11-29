-- =====================================================================
-- FINES - Production | 045: Super Admin (FinOS) vidi vse strani
--  * Super Admin z vklopljeno aplikacijo v FinOS ima vse strani, ne glede na Dostop uporabnikov
--    (izračuna se sproti - velja tudi za vsakega prihodnjega Super Admina)
--  * za ostale uporabnike se nič ne spremeni
-- Zaženi PO 044_odstopanja_krovnih.sql. Idempotentno.
-- =====================================================================
begin;

create or replace function public.fp_ima_stran(p_href text) returns boolean
language sql stable security definer set search_path = public as $$
  select (fos_je_super_admin() and fos_ima_dostop('fp_uporabniki'))
      or coalesce((select u.vse or p_href = any(u.strani) from fp_uporabniki u where u.user_id = auth.uid() and u.visible), false);
$$;

create or replace function public.fp_moj_dostop() returns public.fp_uporabniki
language plpgsql security definer set search_path = public as $$
declare
  r fp_uporabniki;
begin
  if auth.uid() is null then
    raise exception 'Ni prijave.';
  end if;
  insert into fp_uporabniki (user_id, email, zadnji_obisk)
  values (auth.uid(), coalesce(auth.jwt() ->> 'email', ''), now())
  on conflict (user_id) do update set zadnji_obisk = now(), email = excluded.email
  returning * into r;
  -- samo v odgovoru, zapis v tabeli ostane nespremenjen
  if fos_je_super_admin() and fos_ima_dostop('fp_uporabniki') then
    r.vse := true;
  end if;
  return r;
end;
$$;

-- Super Admini z vklopljeno aplikacijo (v tabeli dostopov so zaklenjeni)
create or replace function public.fp_super_admini() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not fp_ima_stran('/podatki/nastavitve') then
    raise exception 'Ni dostopa do nastavitev.';
  end if;
  return query
    select z.id_uporabnika
    from fos_zaposleni z
    join ln_fos_zaposleni_funkcije lf on lf.id_zaposlenega = z.id and lf.visible
    join fos_funkcije f on f.id = lf.id_funkcije and f.visible and f.koda = 'super_admin'
    join ln_fos_zaposleni_aplikacije la on la.id_zaposlenega = z.id and la.visible
    join fos_aplikacije a on a.id = la.id_aplikacije and a.visible and a.koda = 'fp'
    where z.visible and z.id_uporabnika is not null;
end;
$$;

revoke all on function public.fp_super_admini() from public, anon;
grant execute on function public.fp_super_admini() to authenticated;

commit;
