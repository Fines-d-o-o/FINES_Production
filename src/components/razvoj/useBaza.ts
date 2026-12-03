"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseConfigured } from "@/lib/supabase";
import { izracunajSorodne, naloziBazo, stejUporabo, type Baza, type Sorodna } from "@/lib/razvojKosovnice";
import { naloziIzdaje, porabaPoIdentih, type PorabaIdenta } from "@/lib/razvojPoraba";
import { usePoSyncu } from "@/components/SyncProvider";

export type BazaRazvoja = {
  baza: Baza;
  sorodne: Map<string, Sorodna[]>;
  uporaba: Map<string, number>;
  /** Odstopanja porabe na zaključenih nalogih (Izdaje v proizvodnjo); null = izdaje niso dosegljive. */
  poraba: PorabaIdenta[] | null;
};

// Ena baza za obe strani modula Razvoj (menjava strani ne nalaga znova)
let obljuba: Promise<BazaRazvoja> | null = null;

function nalozi(napredek: (t: string) => void): Promise<BazaRazvoja> {
  // Izdaje so dodaten vir - če niso dosegljive, analiza dela brez njih
  const izdaje = naloziIzdaje().catch(() => null);
  obljuba ??= naloziBazo(napredek)
    .then(async (baza) => {
      napredek("Iščem sorodne kosovnice in porabo v proizvodnji ...");
      const iz = await izdaje;
      return { baza, sorodne: izracunajSorodne(baza), uporaba: stejUporabo(baza), poraba: iz ? porabaPoIdentih(iz) : null };
    })
    .catch((e) => {
      obljuba = null;
      throw e;
    });
  return obljuba;
}

export function useBaza() {
  const [stanje, setStanje] = useState<BazaRazvoja | null>(null);
  const [napredek, setNapredek] = useState("Nalagam kosovnice ...");
  const [napaka, setNapaka] = useState<string | null>(null);

  const naloziZdaj = useCallback(() => {
    if (!supabaseConfigured) return;
    nalozi(setNapredek)
      .then((s) => {
        setNapaka(null);
        setStanje(s);
      })
      .catch((e) => setNapaka(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(naloziZdaj, [naloziZdaj]);
  usePoSyncu(() => {
    obljuba = null;
    naloziZdaj();
  });

  return { podatki: stanje, napredek, napaka };
}
