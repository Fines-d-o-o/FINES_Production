-- =====================================================================
-- FINES - Production | 046: sync uporabnikov iz Authentication
--  * fp_sync_uporabniki() doda manjkajoče uporabnike v fp_uporabniki BREZ dostopa
--    (da jim ga lahko dodeliš pred prvo prijavo); obstoječih ne spreminja; vrne število dodanih
--  * izpusti tiste, ki jim FinOS dostop do aplikacije zapre (isto pravilo kot fos_ima_dostop):
--    neaktiven zaposleni ali zaposleni brez aplikacije fp; uporabnik brez zaposlenega se doda
-- Zaženi PO 045_super_admin.sql. Idempotentno.
-- =====================================================================
begin;

create or replace function public.fp_sync_uporabniki() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_dodanih integer;
begin
  if auth.uid() is null or not fos_ima_dostop('fp_uporabniki') or not fp_ima_stran('/podatki/nastavitve') then
    raise exception 'Ni dostopa do nastavitev.';
  end if;
  insert into fp_uporabniki (user_id, email)
  select u.id, u.email
  from auth.users u
  where u.email is not null and not u.is_anonymous and u.deleted_at is null
    and (
      not exists (select 1 from fos_zaposleni z where z.id_uporabnika = u.id)
      or exists (
        select 1
        from fos_zaposleni z
        join ln_fos_zaposleni_aplikacije la on la.id_zaposlenega = z.id and la.visible
        join fos_aplikacije a on a.id = la.id_aplikacije and a.visible and a.koda = 'fp'
        where z.id_uporabnika = u.id and z.visible
      )
    )
  on conflict (user_id) do nothing;
  get diagnostics v_dodanih = row_count;
  return v_dodanih;
end;
$$;

revoke all on function public.fp_sync_uporabniki() from public, anon;
grant execute on function public.fp_sync_uporabniki() to authenticated;

commit;
