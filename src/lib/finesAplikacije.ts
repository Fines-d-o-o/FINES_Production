// Fines aplikacije - trak in vrtiljak pod prijavnim oknom (standard »Prijava in dostop«). ENAKA datoteka v vseh
// aplikacijah (kanonični seznam je v FINES_Standardi/app_instructions.md). Brez branja iz baze: prijava je pred prijavo.
// Slike (3D logotip, banner) so v javnem bucketu `fines-mediji` (standard »Generirane slike«), ne v projektu.

export type FinesAplikacija = {
  koda: string; // koda iz fos_aplikacije (fos = FIN:OS sam)
  ime: string;
  kratko: string; // na traku (telefon)
  opis: string;
  url: string | null; // null = naslov še ni vpisan
  ikona: "os" | "produkcija" | "kontrola" | "oprema" | "navodila"; // nadomestna ikona, dokler se slika ne naloži
  naslov: [string, string]; // naslov v vrtiljaku: 1. vrstica bela, 2. oranžna
  lastnosti: string[]; // 3 glavne funkcije
};

export const FINES_APLIKACIJE: FinesAplikacija[] = [
  {
    koda: "fos",
    ime: "FIN:OS",
    kratko: "FIN:OS",
    opis: "Administracija in Moj Fines",
    url: "https://finos-mu.vercel.app",
    ikona: "os",
    naslov: ["People Bake", "for People."],
    lastnosti: ["Delovni čas in odsotnosti", "Zaposleni in dostopi do aplikacij", "Kartice, FIN:DOOR in FIN:TV"],
  },
  {
    koda: "fp",
    ime: "Fines - Production",
    kratko: "Production",
    opis: "Proizvodnja, skladišče, planiranje",
    url: "https://finesproduction.vercel.app",
    ikona: "produkcija",
    naslov: ["Proizvodnja", "pod nadzorom."],
    lastnosti: ["Planiranje in obremenitev", "Skladišče in kosovnice", "Analize, KPI in auditi"],
  },
  {
    koda: "kp",
    ime: "Kontrolne točke",
    kratko: "Kontrolne točke",
    opis: "Kontrola kakovosti izdelkov",
    url: "https://kontrolnetocke.vercel.app",
    ikona: "kontrola",
    naslov: ["Kakovost", "brez kompromisov."],
    lastnosti: ["Kontrolni postopki in meje", "Testiranje po delovnih nalogih", "Rezultati za vsak izdelek"],
  },
  {
    koda: "rbo",
    ime: "Rabljena oprema",
    kratko: "Rabljena oprema",
    opis: "Evidenca rabljene opreme",
    url: "https://rabljena-oprema.vercel.app",
    ikona: "oprema",
    naslov: ["Rabljena oprema,", "drugo življenje."],
    lastnosti: ["Evidenca s slikami in stanjem", "Prodaja, posoja in rezervacije", "Statusni list in kartoteka"],
  },
  {
    koda: "wi",
    ime: "Work Instructions",
    kratko: "Navodila",
    opis: "Delovna navodila in AI video",
    url: "https://finesworkinstructions-seven.vercel.app",
    ikona: "navodila",
    naslov: ["Znanje", "za vsak korak."],
    lastnosti: ["Delovna navodila po korakih", "AI video navodila", "Usposabljanje zaposlenih"],
  },
];

/** Verzija slik v bucketu (nova slika = nova mapa, ker CDN hrani staro). */
export const MEDIJI_VERZIJA = "v2";

/** Javni naslov slike aplikacije v bucketu fines-mediji (supabaseUrl = NEXT_PUBLIC_SUPABASE_URL / VITE_SUPABASE_URL). */
export function medijAplikacije(supabaseUrl: string | undefined, koda: string, vrsta: "logo" | "banner"): string | null {
  if (!supabaseUrl) return null;
  return `${supabaseUrl}/storage/v1/object/public/fines-mediji/aplikacije/${MEDIJI_VERZIJA}/${vrsta}_${koda}.webp`;
}
