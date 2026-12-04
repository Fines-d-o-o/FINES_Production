import { useEffect, useState } from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { getSupabase, supabaseConfigured } from "./supabase";

/**
 * Naslov ob odprtju strani, preden ga Supabase počisti: povezava iz e-maila za novo geslo pride kot
 * #access_token=...&type=recovery, potekla / že uporabljena pa kot #error=...&error_code=otp_expired.
 */
const ZACETNI_HASH = typeof window !== "undefined" ? new URLSearchParams(window.location.hash.slice(1)) : null;

/**
 * Trenutna seja (Supabase Auth). undefined = še preverjam, null = ni prijave.
 * Seja ostane shranjena v brskalniku, dokler se uporabnik ne odjavi (Izhod).
 */
export function useSeja(): Session | null | undefined {
  const [seja, setSeja] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => setSeja(data.session));
    const { data } = sb.auth.onAuthStateChange((_dogodek, s) => setSeja(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return seja;
}

/**
 * true = uporabnik je prišel s povezave za novo geslo. Seja takrat že obstaja, a aplikacija mora najprej
 * pokazati okno za novo geslo (sicer bi bil prijavljen brez gesla). Ostane true, dokler ne pokličeš koncaj().
 */
export function useObnovaGesla(): { obnova: boolean; koncaj: () => void } {
  // povezava iz e-maila (#...type=recovery) je znana že ob odprtju strani; brez seje se ne pokaže nič od tega
  const [obnova, setObnova] = useState(() => ZACETNI_HASH?.get("type") === "recovery");

  useEffect(() => {
    if (!supabaseConfigured) return;
    const { data } = getSupabase().auth.onAuthStateChange((dogodek) => {
      if (dogodek === "PASSWORD_RECOVERY") setObnova(true);
      if (dogodek === "SIGNED_OUT") setObnova(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return { obnova, koncaj: () => setObnova(false) };
}

/** Napaka povezave iz e-maila (potekla ali že uporabljena), sicer null. */
export function napakaPovezave(): string | null {
  if (!ZACETNI_HASH?.get("error")) return null;
  return ZACETNI_HASH.get("error_code") === "otp_expired"
    ? "Povezava za novo geslo je potekla ali je bila že uporabljena. Zahtevaj novo povezavo."
    : "Povezava za novo geslo ni veljavna. Zahtevaj novo povezavo.";
}

function sporocilo(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Napačen e-mail ali geslo.";
    case "same_password":
      return "Novo geslo mora biti drugačno od starega.";
    case "weak_password":
      return "Geslo je prešibko. Uporabi daljše geslo (vsaj 8 znakov, črke in številke).";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Preveč zahtev. Počakaj nekaj minut in poskusi znova.";
    case "email_address_invalid":
      return "E-mail ni veljaven.";
    default:
      return error.message === "Invalid login credentials" ? "Napačen e-mail ali geslo." : error.message;
  }
}

/**
 * 1. korak prijave: ali račun obstaja (FinOS `fos_prijava_obstaja`, vrne samo da / ne).
 * null = preverjanje ni uspelo (npr. migracija 038 še ni pognana) - prijava gre naprej na geslo.
 */
export async function obstajaRacun(vnos: string): Promise<boolean | null> {
  const { data, error } = await getSupabase().rpc("fos_prijava_obstaja", { p_vnos: vnos.trim() });
  return error ? null : data === true;
}

export async function prijava(email: string, geslo: string) {
  const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password: geslo });
  if (error) throw new Error(sporocilo(error));
}

/**
 * Pošlje e-mail s povezavo za novo geslo. Povezava se vrne v TO aplikacijo (vse Fines aplikacije imajo isti
 * Supabase projekt) - naslov mora biti v Supabase → Authentication → URL Configuration → Redirect URLs,
 * sicer Supabase pošlje na Site URL (drugo aplikacijo).
 */
export async function posljiPovezavoZaGeslo(email: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/`,
  });
  if (error) throw new Error(sporocilo(error));
}

export async function nastaviNovoGeslo(geslo: string) {
  const { error } = await getSupabase().auth.updateUser({ password: geslo });
  if (error) throw new Error(sporocilo(error));
}

export async function odjava() {
  await getSupabase().auth.signOut();
}
