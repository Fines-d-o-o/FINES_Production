// RAZVOJ → Analiza kosovnic: "Ni napaka" - ugotovitve, ki jih je razvoj preveril in so pravilne.
// Zapis velja za kosovnico + pravilo + komponento ali "povsod" (vse kosovnice s to komponento in tem pravilom).
// Tabela fp_kos_preverjeno (migracija 049); razveljavitev = visible false.

import { getSupabase } from "./supabase";
import type { Ugotovitev } from "./razvojAnaliza";

export type Preverjeno = { id: number; kosovnica: string | null; koda: string; komponenta: string; opomba: string; avtor: string | null; created_at: string };

export async function naloziPreverjene(): Promise<Preverjeno[]> {
  const { data, error } = await getSupabase().from("fp_kos_preverjeno").select("id, kosovnica, koda, komponenta, opomba, avtor, created_at").eq("visible", true);
  if (error) throw new Error(error.message);
  return (data ?? []) as Preverjeno[];
}

const kljuc = (kosovnica: string | null, koda: string, komponenta: string | null) => `${kosovnica ?? "*"}|${koda}|${komponenta ?? ""}`;

/** Iskalnik: zapis, ki velja za ugotovitev (najprej za to kosovnico, nato "povsod"). */
export function iskalnikPreverjenih(zapisi: Preverjeno[]) {
  const m = new Map(zapisi.map((z) => [kljuc(z.kosovnica, z.koda, z.komponenta), z]));
  return (u: Ugotovitev): Preverjeno | undefined => m.get(kljuc(u.kosovnica, u.koda, u.komponenta)) ?? (u.komponenta ? m.get(kljuc(null, u.koda, u.komponenta)) : undefined);
}

export async function oznaciNiNapaka(u: Ugotovitev, povsod: boolean, opomba: string): Promise<void> {
  const { error } = await getSupabase()
    .from("fp_kos_preverjeno")
    .insert({ kosovnica: povsod ? null : u.kosovnica, koda: u.koda, komponenta: u.komponenta ?? "", opomba: opomba.trim() });
  if (error) throw new Error(error.message);
}

export async function razveljaviPreverjeno(id: number): Promise<void> {
  const { error } = await getSupabase().from("fp_kos_preverjeno").update({ visible: false }).eq("id", id);
  if (error) throw new Error(error.message);
}
