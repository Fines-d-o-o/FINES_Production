"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import Image from "next/image";
import {
  ArrowUpRight,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  Factory,
  LayoutDashboard,
  Recycle,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { FINES_APLIKACIJE, medijAplikacije, type FinesAplikacija } from "@/lib/finesAplikacije";

// Skupno prijavno okno Fines aplikacij (standard »Prijava in dostop«): ENAKA datoteka v Production, Work Instructions
// in Rabljena oprema; Kontrolne točke ista postavitev v CSS, FIN:OS ista postavitev v temni temi.
// Od zgoraj: oranžna črta, kartica (logo, 3D znak aplikacije, naslov, koraki prijave), ozek trak vseh Fines aplikacij,
// čez celo širino vrtiljak aplikacij (slika, naslov, funkcije, Odpri), noga z verzijo.

const IKONE: Record<FinesAplikacija["ikona"], LucideIcon> = {
  os: LayoutDashboard,
  produkcija: Factory,
  kontrola: ClipboardCheck,
  oprema: Recycle,
  navodila: BookOpenCheck,
};
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const VRTILJAK_MS = 7000;

/** Vnosno polje prijave: 44 px / 16 px na telefonu (iPhone ne poveča strani), 40 px / 14 px od sm naprej. */
export const POLJE_PRIJAVA =
  "h-11 w-full rounded-lg border border-ink-200 bg-white px-3 text-base text-ink-900 transition-colors focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:h-11 sm:text-[15px]";

/** 3D logotip aplikacije iz bucketa; dokler se ne naloži (ali ga ni), oranžna ploščica z ikono. */
export function AppLogo({ app, velikost, className = "" }: { app: FinesAplikacija; velikost: number; className?: string }) {
  const src = medijAplikacije(SUPABASE_URL, app.koda, "logo");
  const [napaka, setNapaka] = useState(false);
  const Ikona = IKONE[app.ikona];
  if (!src || napaka)
    return (
      <span
        style={{ width: velikost, height: velikost }}
        className={`flex shrink-0 items-center justify-center rounded-[28%] bg-[linear-gradient(135deg,#ee7a3a,#ca5010_55%,#8f380b)] text-white shadow-[0_6px_16px_-6px_rgb(202_80_16/0.7)] ${className}`}
      >
        <Ikona style={{ width: velikost * 0.5, height: velikost * 0.5 }} aria-hidden />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={velikost} height={velikost} onError={() => setNapaka(true)} className={`shrink-0 select-none drop-shadow-[0_8px_14px_rgb(0_0_0/0.25)] ${className}`} />
  );
}

/** Vrtiljak: trenutni indeks, samodejno naprej (ne ob premoru, skritem zavihku ali »manj gibanja«). */
/** Vrtiljak se premika SAMO s časovnikom in puščicama levo / desno (miška, fokus, poteg ga ne premikajo). Ustavi se samo v skritem zavihku in pri "manj gibanja". */
function useVrtiljak(n: number, zacetek: number) {
  const [i, setI] = useState(zacetek);
  const manjGibanja = useSyncExternalStore(
    (p) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", p);
      return () => m.removeEventListener("change", p);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
  const skrito = useSyncExternalStore(
    (p) => {
      document.addEventListener("visibilitychange", p);
      return () => document.removeEventListener("visibilitychange", p);
    },
    () => document.hidden,
    () => true,
  );
  const tece = !manjGibanja && !skrito && n > 1;
  useEffect(() => {
    if (!tece) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), VRTILJAK_MS);
    return () => clearTimeout(t);
  }, [i, tece, n]);
  return {
    i,
    tece,
    naprej: () => setI((x) => (x + 1) % n),
    nazaj: () => setI((x) => (x - 1 + n) % n),
  };
}
type Vrtiljak = ReturnType<typeof useVrtiljak>;

export function PrijavaOkvir({
  aplikacija,
  verzija,
  naslov,
  onSubmit,
  children,
}: {
  /** koda iz FINES_APLIKACIJE (fp, kp, rbo, wi, fos) */
  aplikacija: string;
  verzija?: string;
  /** naslov okna: Prijava, Pozabljeno geslo, Novo geslo, Ni dostopa do aplikacije */
  naslov: string;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const indeks = Math.max(0, FINES_APLIKACIJE.findIndex((a) => a.koda === aplikacija));
  const app = FINES_APLIKACIJE[indeks];
  // vrtiljak začne pri naslednji aplikaciji (trenutno uporabnik že pozna)
  const vrtiljak = useVrtiljak(FINES_APLIKACIJE.length, (indeks + 1) % FINES_APLIKACIJE.length);

  return (
    // stran ni drsna: kartica in trak v naravni višini, vrtiljak zapolni preostanek zaslona (prilagodi se svoji višini - container query)
    <div className="relative flex h-dvh flex-col items-center overflow-x-hidden overflow-y-auto bg-ink-50">
      <span aria-hidden className="absolute inset-x-0 top-0 z-10 h-1 bg-[linear-gradient(90deg,#8f380b,#ca5010_30%,#ee7a3a_60%,#ca5010)]" />
      <div aria-hidden className="fp-prijava-ozadje" />

      {/* zgornji del zapolni prostor nad bannerjem in je sredinsko poravnan */}
      <div className="relative flex w-full flex-[1_0_auto] flex-col items-center justify-center px-3 py-5 sm:px-4 sm:py-8">
        <form
          onSubmit={onSubmit}
          className="fp-prijava-pojav relative flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-ink-200 bg-white/95 p-5 shadow-[0_24px_60px_-22px_rgb(0_0_0/0.28)] backdrop-blur sm:max-w-md sm:gap-5 sm:p-10"
        >
          <Image src="/fines-logo.png" alt="FINES d.o.o. logotip" width={136} height={36} priority className="h-auto w-[120px] self-center sm:w-[150px]" />
          <div className="flex items-center gap-3 rounded-xl bg-ink-50 p-2">
            <AppLogo app={app} velikost={48} className="sm:h-14 sm:w-14" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-base font-bold text-ink-900">{app.ime}</span>
              <span className="truncate text-xs text-ink-500">{app.opis}</span>
            </span>
          </div>
          <h1 className="text-center text-xl font-bold text-ink-900 sm:text-2xl">{naslov}</h1>
          {children}
        </form>

        <AplikacijeTrak trenutna={aplikacija} vrtiljak={vrtiljak} />
      </div>

      <AplikacijeVrtiljak trenutna={aplikacija} vrtiljak={vrtiljak} />

      <p className="relative shrink-0 py-2 text-center text-xs text-ink-400">
        FINES d.o.o. · {app.ime}
        {verzija && ` · v${verzija}`}
      </p>
    </div>
  );
}

/** Trak aplikacij - širok in nizek "dok": logotip + ime v vrsti (telefon: pod logotipom), trenutna označena,
 *  aplikacija, prikazana v vrtiljaku, ima spodaj črto, ki se polni s časovnikom vrtiljaka. Miška vrtiljaka ne premika. */
function AplikacijeTrak({ trenutna, vrtiljak }: { trenutna: string; vrtiljak: Vrtiljak }) {
  return (
    <nav aria-label="Fines aplikacije" className="relative mt-5 w-full max-w-3xl sm:mt-6">
      <span className="absolute -top-2 left-4 z-10 rounded-full border border-ink-200 bg-ink-50 px-2 text-[10px] font-bold uppercase leading-4 tracking-[0.18em] text-ink-400">
        Fines aplikacije
      </span>
      <ul className="grid grid-cols-5 gap-1 rounded-2xl border border-ink-200 bg-white/80 p-1.5 shadow-[0_14px_34px_-20px_rgb(0_0_0/0.4)] backdrop-blur">
        {FINES_APLIKACIJE.map((a, i) => {
          const tukaj = a.koda === trenutna;
          const vVrtiljaku = vrtiljak.i === i;
          const vsebina = (
            <>
              <span className="relative shrink-0">
                <AppLogo app={a} velikost={36} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110 sm:h-10 sm:w-10" />
                {tukaj && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-fines-500 ring-2 ring-white" />}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[10.5px] font-semibold leading-tight text-ink-800 sm:text-[13px]">{a.kratko}</span>
                {tukaj ? (
                  <span className="hidden text-[11px] font-bold text-fines-600 sm:block">Tukaj si</span>
                ) : (
                  <span className="hidden items-center gap-0.5 text-[11px] text-ink-400 transition-colors group-hover:text-fines-600 sm:flex">
                    {a.url ? <>Odpri <ArrowUpRight className="h-3 w-3" aria-hidden /></> : "Kmalu"}
                  </span>
                )}
              </span>
              {/* črta časovnika: aplikacija, ki je trenutno v vrtiljaku */}
              <span aria-hidden className="absolute inset-x-2 bottom-0.5 h-[3px] overflow-hidden rounded-full">
                {vVrtiljaku && (
                  <span
                    key={vrtiljak.i}
                    className={`absolute inset-y-0 left-0 rounded-full bg-fines-500 ${vrtiljak.tece ? "fp-vrtiljak-napredek" : "w-full"}`}
                    style={{ animationDuration: `${VRTILJAK_MS}ms` }}
                  />
                )}
              </span>
            </>
          );
          const razred =
            "group relative flex h-full flex-col items-center gap-1 rounded-xl px-1 pb-2 pt-1.5 text-center transition-all duration-200 sm:flex-row sm:gap-2.5 sm:px-2.5 sm:text-left";
          return (
            <li key={a.koda} className="fp-prijava-ploscica" style={{ ["--i" as string]: i }}>
              {tukaj ? (
                <div aria-current="page" title={`${a.ime} – tukaj si`} className={`${razred} bg-[linear-gradient(135deg,#fdf3ed,#fff)] ring-1 ring-fines-200`}>
                  {vsebina}
                  <span className="sr-only">Tukaj si</span>
                </div>
              ) : a.url ? (
                <a
                  href={a.url}
                  title={`Odpri ${a.ime} – ${a.opis}`}
                  className={`${razred} hover:bg-white hover:shadow-[0_8px_20px_-12px_rgb(0_0_0/0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fines-500`}
                >
                  {vsebina}
                </a>
              ) : (
                <div title={`${a.ime} – naslov še ni vpisan`} className={`${razred} opacity-60`}>
                  {vsebina}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Vrtiljak aplikacij čez celo širino: fotografija desno (na telefonu zgoraj), naslov, funkcije, Odpri; napredek spodaj. */
function AplikacijeVrtiljak({ trenutna, vrtiljak }: { trenutna: string; vrtiljak: Vrtiljak }) {
  const n = FINES_APLIKACIJE.length;
  return (
    <section
      aria-roledescription="vrtiljak"
      aria-label="Predstavitev Fines aplikacij"
      className="fp-vrtiljak relative min-h-0 w-full max-h-[300px] flex-[0_1_34vh] overflow-hidden bg-[#0e0e10] text-white"
    >
      {FINES_APLIKACIJE.map((a, k) => {
        const aktivna = k === vrtiljak.i;
        // naloži samo prikazano in sosednji sliki (prijava ne nalaga vseh fotografij naenkrat)
        const nalozi = aktivna || k === (vrtiljak.i + 1) % n || k === (vrtiljak.i - 1 + n) % n;
        return (
          <Prosojnica key={a.koda} app={a} st={k + 1} n={n} aktivna={aktivna} nalozi={nalozi} tukaj={a.koda === trenutna} />
        );
      })}

      {/* napredek (klik = skok) in puščice */}
      <div className="fp-vrtiljak-kontrole absolute inset-x-0 bottom-0 z-20 flex items-center gap-3 px-5 pb-3 sm:px-[6vw] sm:pb-5">
        <div aria-hidden className="flex flex-1 gap-1.5 sm:max-w-md">
          {FINES_APLIKACIJE.map((a, k) => (
            <span key={a.koda} className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <span
                key={k === vrtiljak.i ? `a${vrtiljak.i}` : "n"}
                className={`absolute inset-y-0 left-0 rounded-full bg-fines-400 ${k === vrtiljak.i ? (vrtiljak.tece ? "fp-vrtiljak-napredek" : "w-full") : k < vrtiljak.i ? "w-full opacity-50" : "w-0"}`}
                style={{ animationDuration: `${VRTILJAK_MS}ms` }}
              />
            </span>
          ))}
        </div>
        <button
          type="button"
          title="Prejšnja aplikacija"
          aria-label="Prejšnja aplikacija"
          onClick={vrtiljak.nazaj}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 backdrop-blur transition hover:border-fines-400 hover:bg-fines-500/20"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <button
          type="button"
          title="Naslednja aplikacija"
          aria-label="Naslednja aplikacija"
          onClick={vrtiljak.naprej}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 backdrop-blur transition hover:border-fines-400 hover:bg-fines-500/20"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </section>
  );
}

function Prosojnica({ app, st, n, aktivna, nalozi, tukaj }: { app: FinesAplikacija; st: number; n: number; aktivna: boolean; nalozi: boolean; tukaj: boolean }) {
  const src = medijAplikacije(SUPABASE_URL, app.koda, "banner");
  const [napaka, setNapaka] = useState(false);
  const Ikona = IKONE[app.ikona];
  return (
    <div
      aria-hidden={!aktivna}
      aria-roledescription="prosojnica"
      aria-label={`${st} od ${n}: ${app.ime}`}
      className={`absolute inset-0 transition-opacity duration-700 ease-out ${aktivna ? "z-10 opacity-100" : "pointer-events-none opacity-0"}`}
    >
      {/* fotografija: telefon čez celo prosojnico, od sm naprej desnih 64 % */}
      <div className="absolute inset-0 overflow-hidden sm:left-[36%]">
        {src && nalozi && !napaka ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" onError={() => setNapaka(true)} className={`h-full w-full object-cover ${aktivna ? "fp-vrtiljak-zoom" : ""}`} />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_60%_45%,rgb(238_122_58/0.45),transparent_65%)]">
            <Ikona className="h-24 w-24 text-white/15" aria-hidden />
          </div>
        )}
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(0deg,#0e0e10_15%,rgb(14_14_16/0.6)_55%,rgb(14_14_16/0.2))] sm:bg-[linear-gradient(90deg,#0e0e10,rgb(14_14_16/0.55)_30%,transparent_65%)]" />
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgb(238_122_58/0.25),transparent_45%)] mix-blend-screen" />
      </div>

      {/* besedilo */}
      <div
        key={aktivna ? "a" : "n"}
        className="fp-vrtiljak-besedilo absolute inset-x-0 bottom-12 top-0 flex flex-col justify-end gap-2.5 px-5 sm:bottom-14 sm:right-auto sm:w-[52%] sm:justify-center sm:pl-[6vw]"
      >
        <span aria-hidden className="fp-vrtiljak-zastavica fp-vrtiljak-skrij-3 h-9 w-7 shrink-0 bg-fines-500" />
        <div className={`fp-vrtiljak-skrij-1 flex items-center gap-3 ${aktivna ? "fp-vrtiljak-vstop" : ""}`}>
          <AppLogo app={app} velikost={40} />
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">
            {app.ime} · {String(st).padStart(2, "0")}/{String(n).padStart(2, "0")}
          </span>
        </div>
        <h2 className={`fp-vrtiljak-naslov font-extrabold leading-[1.05] tracking-tight ${aktivna ? "fp-vrtiljak-vstop" : ""}`} style={{ animationDelay: "80ms" }}>
          {app.naslov[0]}
          <br />
          <span className="text-fines-400">{app.naslov[1]}</span>
        </h2>
        <ul className={`fp-vrtiljak-skrij-2 flex flex-col gap-1 text-sm text-white/75 ${aktivna ? "fp-vrtiljak-vstop" : ""}`} style={{ animationDelay: "160ms" }}>
          {app.lastnosti.map((l) => (
            <li key={l} className="flex items-center gap-2">
              <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-fines-400" />
              {l}
            </li>
          ))}
        </ul>
        <div className={`fp-vrtiljak-skrij-0 mt-1 ${aktivna ? "fp-vrtiljak-vstop" : ""}`} style={{ animationDelay: "240ms" }}>
          {tukaj ? (
            <span className="inline-flex h-10 items-center rounded-lg border border-white/20 bg-white/10 px-4 text-sm font-semibold">Tukaj si</span>
          ) : app.url ? (
            <a
              href={app.url}
              tabIndex={aktivna ? 0 : -1}
              title={`Odpri ${app.ime}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-fines-500 px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgb(238_122_58/0.9)] transition hover:bg-fines-600"
            >
              Odpri {app.kratko}
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
          ) : (
            <span className="inline-flex h-10 items-center rounded-lg border border-white/15 px-4 text-sm text-white/55">Naslov še ni vpisan</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Polje z oznako nad njim. */
export function PrijavaPolje({ oznaka, ...vnos }: { oznaka: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">
      {oznaka}
      <input {...vnos} className={POLJE_PRIJAVA} />
    </label>
  );
}

/** 2. korak prijave: vpisan e-mail / uporabniško ime z gumbom Zamenjaj (+ skrito polje za upravitelja gesel). */
export function PrijavaIdentiteta({ vrednost, onZamenjaj, autoComplete = "username" }: { vrednost: string; onZamenjaj: () => void; autoComplete?: string }) {
  return (
    <div className="fp-prijava-korak flex items-center gap-3 rounded-full border border-ink-200 bg-ink-50 py-1.5 pl-1.5 pr-1.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fines-50 text-fines-600">
        <UserRound className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-800">{vrednost}</span>
      <input type="text" autoComplete={autoComplete} value={vrednost} readOnly tabIndex={-1} aria-hidden className="sr-only" />
      <button
        type="button"
        title="Prijava z drugim uporabnikom"
        onClick={onZamenjaj}
        className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold text-fines-600 transition-colors hover:bg-fines-50"
      >
        Zamenjaj
      </button>
    </div>
  );
}

/** Geslo z gumbom pokaži / skrij (pokazi + setPokazi skupna za »Novo geslo« in »Ponovi geslo«). */
export function PrijavaGeslo({
  oznaka,
  pokazi: zunanjiPokazi,
  setPokazi: zunanjiSetPokazi,
  ...vnos
}: { oznaka: string; pokazi?: boolean; setPokazi?: (v: boolean) => void } & InputHTMLAttributes<HTMLInputElement>) {
  const [notranji, setNotranji] = useState(false);
  const pokazi = zunanjiPokazi ?? notranji;
  const setPokazi = zunanjiSetPokazi ?? setNotranji;
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">
      {oznaka}
      <span className="relative">
        <input {...vnos} type={pokazi ? "text" : "password"} className={`${POLJE_PRIJAVA} pr-11`} />
        <button
          type="button"
          title={pokazi ? "Skrij vpisano geslo" : "Pokaži vpisano geslo"}
          aria-label={pokazi ? "Skrij vpisano geslo" : "Pokaži vpisano geslo"}
          onClick={() => setPokazi(!pokazi)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-500 hover:text-fines-500"
        >
          {pokazi ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </span>
    </label>
  );
}
