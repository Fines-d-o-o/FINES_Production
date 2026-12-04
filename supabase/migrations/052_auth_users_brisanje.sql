-- =====================================================================
-- FINES - Production | 052: brisanje uporabnikov v Supabase (Authentication → Users → Delete user)
--
-- Težava: tuji ključi na auth.users brez ON DELETE pravila → Postgres zavrne brisanje
-- ("Database error deleting user"). Glej supabase.com/kb/troubleshooting/dashboard-errors-when-managing-users.
--
-- Pravila:
--   dostopi do aplikacij (fp_/wi_/kp_uporabniki)            → ON DELETE CASCADE  (brez login-a ni dostopa)
--   zaposleni in zgodovina (fos_zaposleni, fos_dogodki,
--   fos_zahtevki)                                            → ON DELETE SET NULL (zapisi ostanejo, samo brez povezave na login)
--   kp_testi.tester_id → kp_uporabniki ostane NO ACTION: uporabnika, ki ima teste, baza ne pusti izbrisati
--   (testi se ne izgubijo).
--
-- Skupni Supabase projekt (vse aplikacije). Idempotentno.
-- =====================================================================

begin;

alter table public.fp_uporabniki drop constraint if exists fp_uporabniki_user_id_fkey;
alter table public.fp_uporabniki add constraint fp_uporabniki_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.wi_uporabniki drop constraint if exists wi_uporabniki_user_id_fkey;
alter table public.wi_uporabniki add constraint wi_uporabniki_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.kp_uporabniki drop constraint if exists kp_uporabniki_id_fkey;
alter table public.kp_uporabniki add constraint kp_uporabniki_id_fkey
  foreign key (id) references auth.users(id) on delete cascade;

alter table public.fos_zaposleni drop constraint if exists fos_zaposleni_id_uporabnika_fkey;
alter table public.fos_zaposleni add constraint fos_zaposleni_id_uporabnika_fkey
  foreign key (id_uporabnika) references auth.users(id) on delete set null;

alter table public.fos_dogodki drop constraint if exists fos_dogodki_spregledal_fkey;
alter table public.fos_dogodki add constraint fos_dogodki_spregledal_fkey
  foreign key (spregledal) references auth.users(id) on delete set null;

alter table public.fos_dogodki drop constraint if exists fos_dogodki_vnesel_fkey;
alter table public.fos_dogodki add constraint fos_dogodki_vnesel_fkey
  foreign key (vnesel) references auth.users(id) on delete set null;

alter table public.fos_zahtevki drop constraint if exists fos_zahtevki_odlocil_uporabnik_fkey;
alter table public.fos_zahtevki add constraint fos_zahtevki_odlocil_uporabnik_fkey
  foreign key (odlocil_uporabnik) references auth.users(id) on delete set null;

commit;
