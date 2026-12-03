"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, BookCheck, CalendarClock, ChevronDown, ChevronRight, ChevronUp, ExternalLink, GitCompareArrows, Maximize2, Minimize2, ListTree, RotateCcw, ScanSearch } from "lucide-react";
import { supabaseConfigured } from "@/lib/supabase";
import { ujemaIskanje, ujemaIzdelek } from "@/lib/iskanje";
import { formatNum } from "@/lib/stevila";
import { formatDatumUra, formatShort } from "@/lib/dates";
import { KONCNI, jeAktiven, primerljivKlasifikat, razvijDoKosov, type Baza, type Kosovnica } from "@/lib/razvojKosovnice";
import { modelIzdelka } from "@/lib/razvojOpcije";
import { ugotovitvePorabe } from "@/lib/razvojPoraba";
import { ugotovitveSpremljevalcev, type PrimerPara } from "@/lib/razvojSpremljevalci";
import { PRAVILA, RESNOST, SKUPINE, analizirajVse, type Dokaz, type KodaPravila, type Resnost, type Skupina, type Ugotovitev } from "@/lib/razvojAnaliza";
import { PodatkiVir } from "@/components/PodatkiVir";
import { Button } from "@/components/ui/Button";
import { useEsc } from "@/components/ui/useEsc";
import { FilterCheckbox, FilterIskanje, FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { FilterKartica, type KarticaBarva } from "@/components/ui/FilterKartica";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Izvoz } from "@/components/ui/Izvoz";
import { Modal } from "@/components/ui/Modal";
import { ConfigMissing, ErrorText, WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaDrsnik, TabelaOkvir, useRazvrscanje } from "@/components/ui/Tabela";
import { Zavihki } from "@/components/ui/Zavihki";
import { useBaza, type BazaRazvoja } from "./useBaza";
import { TABELA, ZnackaResnosti, prenesiExcel } from "./skupno";
import { PlanPopravkov } from "./PlanPopravkov";
import { GumbNiNapaka, PreverjenoProvider, usePreverjeno } from "./NiNapaka";
import { GumbPopraviPovsod, PravilaProvider, SeznamPravil, usePravilaRazvoja } from "./PopraviPovsod";
import { uporabiPravila } from "@/lib/razvojPravila";
import { OgledCtx, OznakaOgleda, useVrsticaOgleda, type Ogled } from "./ogled";
import { NapredekKosovnic } from "./NapredekKosovnic";
import { izracunajMetriko, type Metrika } from "@/lib/razvojNapredek";
import { CHANGELOG } from "@/lib/changelog";

// =====================================================================
// FILTRI
// =====================================================================

type Pogled = "ugotovitve" | "kosovnice" | "plan" | "primerjava" | "pravila";
const IME_POGLEDA: Record<Pogled, string> = { kosovnice: "Po kosovnicah", ugotovitve: "Vse ugotovitve", plan: "Plan popravkov", primerjava: "Primerjava", pravila: "Pravila razvoja" };

/** Plast v oknu pregleda: kosovnica ali primerjava. Okno ima pot (drobtine) in Nazaj - zavihek pod njim se ne spremeni. */
type Plast = { vrsta: "kosovnica"; sifra: string; ugotovitev?: string } | { vrsta: "primerjava"; naslov: string; sifre: string[] };
type Obseg = "kosovnice" | "sestavi";
type Status = "aktivni" | "vsi";
type Preverjanje = "odprte" | "ni_napaka" | "vse";
type NacinPrimerjave = "neposredno" | "kosi";

type Filtri = {
  iskanje: string;
  obseg: Obseg;
  status: Status;
  klasifikati: string[];
  resnosti: string[];
  pravila: string[];
  skupine: Skupina[];
  /** Filtri končnih izdelkov (iz šifranta identov): kratica, model, družina. */
  vrste: string[];
  modeli: string[];
  druzine: string[];
  /** Odprte = brez ugotovitev, ki jih je razvoj označil »Ni napaka«. */
  preverjanje: Preverjanje;
};

const PRIVZETA_PRAVILA = (Object.keys(PRAVILA) as KodaPravila[]).filter((k) => PRAVILA[k].privzeto);
const PRIVZETO: Filtri = { iskanje: "", obseg: "sestavi", status: "aktivni", klasifikati: [], resnosti: [], pravila: PRIVZETA_PRAVILA, skupine: Object.keys(SKUPINE) as Skupina[], vrste: [], modeli: [], druzine: [], preverjanje: "odprte" };

const BARVA_SKUPINE: Record<Skupina, KarticaBarva> = {
  struktura: { trak: "bg-fines-500", aktivna: "border-fines-500 bg-fines-50", ikona: "text-fines-500" },
  kolicine: { trak: "bg-sync-500", aktivna: "border-sync-500 bg-sync-50", ikona: "text-sync-500" },
  status: { trak: "bg-nok-500", aktivna: "border-nok-500 bg-nok-50", ikona: "text-nok-500" },
  sorodni: { trak: "bg-warn-500", aktivna: "border-warn-500 bg-warn-50", ikona: "text-warn-500" },
  spremljevalci: { trak: "bg-fines-400", aktivna: "border-fines-400 bg-fines-50", ikona: "text-fines-400" },
  proizvodnja: { trak: "bg-ok-500", aktivna: "border-ok-500 bg-ok-50", ikona: "text-ok-600" },
  pravila: { trak: "bg-nok-600", aktivna: "border-nok-600 bg-nok-50", ikona: "text-nok-600" },
};

const KLASIFIKATI: Record<string, string> = { "100": "Izdelki", "110": "Unikati", "111": "Prototipi", "099": "Sestavi", "097": "Zvarjenci / kovinski deli", "096": "Polizdelki" };
const NAJVEC_VRSTIC = 500;
const NAJVEC_STOLPCEV = 40;

const aktivnaKosovnica = (baza: Baza, sifra: string) => {
  const i = baza.identi.get(sifra);
  return !i || (jeAktiven(i.status) && !i.neaktiven);
};

/** Vrsta (kratica), model in družina končnega izdelka; različice brez podatka jih dobijo iz osnovne šifre. */
function lastnostiIzdelka(baza: Baza, sifra: string) {
  const i = baza.identi.get(sifra);
  const o = baza.identi.get(sifra.split(".")[0]);
  return { vrsta: i?.kratica || o?.kratica || null, model: modelIzdelka(baza, sifra), druzina: i?.druzina || o?.druzina || null };
}

/** Vsi sestavi pod kosovnico (ki imajo svojo kosovnico). */
function sestaviPod(baza: Baza, sifra: string, out: Set<string>) {
  for (const p of baza.kosovnice.get(sifra)?.komponente ?? []) {
    if (baza.kosovnice.has(p.sifra) && !out.has(p.sifra)) {
      out.add(p.sifra);
      sestaviPod(baza, p.sifra, out);
    }
  }
}

// =====================================================================
// STRAN
// =====================================================================

export function AnalizaKosovnic() {
  const { podatki, napredek, napaka } = useBaza();
  const [metrika, setMetrika] = useState<Metrika | null>(null);
  if (!supabaseConfigured) return <ConfigMissing />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[min(100%,18rem)] flex-1">
          <h2 className="text-xl font-bold">Analiza kosovnic</h2>
          <p className="text-sm text-ink-500">
            Aplikacija pregleda vse kosovnice iz ERP in predlaga, kje so verjetno napake. Z iskanjem izberi kosovnice, ki te zanimajo (npr. »podstavek FD-86«), in jih primerjaj med seboj.
          </p>
        </div>
        <NapredekKosovnic metrika={metrika} />
        <PodatkiVir kljuci={["kosovnice", "identi", "izdaje"]} />
      </div>
      {napaka && <ErrorText>{napaka}</ErrorText>}
      {!podatki && !napaka && (
        <div className="fp-card flex items-center gap-3 p-4 text-sm text-ink-600">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-sync-500 border-t-transparent" aria-hidden />
          {napredek}
        </div>
      )}
      {podatki && (
        <PreverjenoProvider>
          <PravilaProvider baza={podatki.baza}>
            <Vsebina podatki={podatki} onMetrika={setMetrika} />
          </PravilaProvider>
        </PreverjenoProvider>
      )}
    </div>
  );
}

function Vsebina({ podatki, onMetrika }: { podatki: BazaRazvoja; onMetrika: (m: Metrika | null) => void }) {
  const { baza, sorodne, uporaba, poraba } = podatki;
  const izAnalize = useMemo(
    () => [...analizirajVse(baza, sorodne), ...ugotovitveSpremljevalcev(baza), ...(poraba ? ugotovitvePorabe(baza, poraba) : [])],
    [baza, sorodne, poraba],
  );
  // Pravila razvoja (»Popravi povsod«): kršitve + nadomestijo ugotovitve analize o isti komponenti v svojem obsegu
  const { pravila: pravilaRazvoja, napaka: napakaPravil, nalozeno: pravilaNalozena } = usePravilaRazvoja();
  const vseIzracunane = useMemo(() => uporabiPravila(baza, pravilaRazvoja, izAnalize), [baza, pravilaRazvoja, izAnalize]);
  const [f, setF] = useState<Filtri>(PRIVZETO);
  const { najdi: preverjena, napaka: napakaPreverjenih, nalozeno: preverjenoNalozeno } = usePreverjeno();
  // Napredek popravkov: vedno s privzetimi filtri (aktivne, privzeta pravila, odprte), ne glede na filtre na strani.
  // Samo ko je vse naloženo brez napak - sicer bi napol naložena stran zapisala napačno število.
  const metrika = useMemo(() => {
    if (!poraba || !preverjenoNalozeno || napakaPreverjenih || !pravilaNalozena || napakaPravil) return null;
    const privzeta = new Set<string>(PRIVZETA_PRAVILA);
    const vPrivzetih = vseIzracunane.filter((u) => privzeta.has(u.koda) && baza.kosovnice.has(u.kosovnica) && aktivnaKosovnica(baza, u.kosovnica));
    const odprte = vPrivzetih.filter((u) => !preverjena(u));
    let aktivnih = 0;
    for (const k of baza.kosovnice.values()) if (aktivnaKosovnica(baza, k.sifra)) aktivnih++;
    return izracunajMetriko(odprte, vPrivzetih.length - odprte.length, aktivnih, baza, CHANGELOG[0].verzija);
  }, [baza, poraba, vseIzracunane, preverjena, preverjenoNalozeno, napakaPreverjenih, pravilaNalozena, napakaPravil]);
  useEffect(() => onMetrika(metrika), [metrika, onMetrika]);
  const steviloNiNapaka = useMemo(() => vseIzracunane.filter((u) => preverjena(u)).length, [vseIzracunane, preverjena]);
  const vse = useMemo(
    () => (f.preverjanje === "vse" ? vseIzracunane : vseIzracunane.filter((u) => !preverjena(u) === (f.preverjanje === "odprte"))),
    [vseIzracunane, preverjena, f.preverjanje],
  );
  const [pogled, setPogled] = useState<Pogled>("kosovnice");
  const [pot, setPot] = useState<Plast[]>([]);
  const [ogled, setOgled] = useState<Ogled>({ zadnja: null, ogledane: new Set() });
  const [obiskani, setObiskani] = useState<Set<Pogled>>(() => new Set<Pogled>(["kosovnice"]));
  const pomiki = useRef<Partial<Record<Pogled, number>>>({});
  const spremeni = (d: Partial<Filtri>) => setF((x) => ({ ...x, ...d }));

  // Kosovnice, ki ustrezajo iskanju (in klasifikatu, statusu)
  const lastnosti = useMemo(() => {
    const m = new Map<string, ReturnType<typeof lastnostiIzdelka>>();
    for (const k of baza.kosovnice.values()) if (KONCNI.has(k.klasifikat ?? "")) m.set(k.sifra, lastnostiIzdelka(baza, k.sifra));
    return m;
  }, [baza]);
  const moznosti = useMemo(() => {
    const zberi = (kljuc: "vrsta" | "model" | "druzina") => [...new Set([...lastnosti.values()].map((l) => l[kljuc]).filter((x): x is string => !!x))].sort();
    return { vrste: zberi("vrsta"), modeli: zberi("model"), druzine: zberi("druzina") };
  }, [lastnosti]);
  const filtriIzdelka = f.vrste.length + f.modeli.length + f.druzine.length > 0;
  /** Iskanje ali filter izdelkov: prikazane so najdene kosovnice, njihovi sestavi so pod njimi. */
  const izbor = !!f.iskanje.trim() || filtriIzdelka;

  const izbrane = useMemo(
    () =>
      [...baza.kosovnice.values()].filter((k) => {
        if (f.klasifikati.length && !f.klasifikati.includes(k.klasifikat ?? "")) return false;
        if (f.status !== "vsi" && !aktivnaKosovnica(baza, k.sifra)) return false;
        if (filtriIzdelka) {
          const l = lastnosti.get(k.sifra);
          if (!l) return false;
          if (f.vrste.length && !f.vrste.includes(l.vrsta ?? "")) return false;
          if (f.modeli.length && !f.modeli.includes(l.model ?? "")) return false;
          if (f.druzine.length && !f.druzine.includes(l.druzina ?? "")) return false;
        }
        return ujemaIzdelek(f.iskanje, k.sifra, k.naziv, k.risp);
      }),
    [baza, f.klasifikati, f.status, f.iskanje, f.vrste, f.modeli, f.druzine, filtriIzdelka, lastnosti],
  );
  // Obseg: izbrane + (po izbiri) vsi sestavi v njih
  const obseg = useMemo(() => {
    const s = new Set(izbrane.map((k) => k.sifra));
    if (f.obseg === "sestavi" && izbor) for (const k of izbrane) sestaviPod(baza, k.sifra, s);
    return s;
  }, [baza, izbrane, f.obseg, izbor]);

  const brezSkupine = useMemo(
    () => vse.filter((u) => obseg.has(u.kosovnica) && f.pravila.includes(u.koda) && (!f.resnosti.length || f.resnosti.includes(u.resnost))),
    [vse, obseg, f.pravila, f.resnosti],
  );
  const ugotovitve = useMemo(() => brezSkupine.filter((u) => f.skupine.includes(PRAVILA[u.koda].skupina)), [brezSkupine, f.skupine]);
  // Plan popravkov: ugotovitve po pravilih, resnosti in skupinah, a brez iskanja (obseg določajo nalogi na planu)
  const poKosovniciPlan = useMemo(() => {
    const m = new Map<string, Ugotovitev[]>();
    for (const u of vse)
      if (f.pravila.includes(u.koda) && (!f.resnosti.length || f.resnosti.includes(u.resnost)) && f.skupine.includes(PRAVILA[u.koda].skupina))
        m.set(u.kosovnica, [...(m.get(u.kosovnica) ?? []), u]);
    return m;
  }, [vse, f.pravila, f.resnosti, f.skupine]);
  const poKosovnici = useMemo(() => {
    const m = new Map<string, Ugotovitev[]>();
    for (const u of ugotovitve) m.set(u.kosovnica, [...(m.get(u.kosovnica) ?? []), u]);
    return m;
  }, [ugotovitve]);

  const ponastavljeno = JSON.stringify(f) === JSON.stringify(PRIVZETO);
  // --- Navigacija: seznam (zavihek) ostane, kosovnice in primerjave se odpirajo v oknu s potjo ---
  const oglej = (sifre: string[], zadnja?: Ogled["zadnja"]) =>
    setOgled((o) => ({ zadnja: zadnja === undefined ? o.zadnja : zadnja, ogledane: new Set([...o.ogledane, ...sifre]) }));
  /** Iz seznama: novo okno (pot se začne znova), vrstica postane "zadnja". */
  const odpriIzSeznama = (sifra: string, ugotovitev?: string) => {
    setPot([{ vrsta: "kosovnica", sifra, ugotovitev }]);
    oglej([sifra], { sifra, ugotovitev });
  };
  /** Iz seznama, a skozi kosovnico vrstice (npr. sorodna v razprti ugotovitvi): pot = izvor → cilj. */
  const odpriPrekoIzvora = (izvor: string, sifra: string, ugotovitev?: string) => {
    setPot([{ vrsta: "kosovnica", sifra: izvor, ugotovitev }, { vrsta: "kosovnica", sifra }]);
    oglej([izvor, sifra], { sifra: izvor, ugotovitev });
  };
  /** V oknu: nova plast na poti. */
  const odpriVOknu = (sifra: string) => {
    setPot((p) => [...p, { vrsta: "kosovnica", sifra }]);
    oglej([sifra]);
  };
  const primerjajVOknu = (naslov: string, sifre: string[]) => {
    setPot((p) => [...(p.length ? p : [{ vrsta: "kosovnica" as const, sifra: sifre[0] }]), { vrsta: "primerjava", naslov, sifre }]);
    oglej([sifre[0]], pot.length ? undefined : { sifra: sifre[0] });
  };
  const zamenjajPogled = (v: Pogled) => {
    pomiki.current[pogled] = window.scrollY;
    setPogled(v);
    setObiskani((o) => (o.has(v) ? o : new Set([...o, v])));
  };
  // Vrnitev na zavihek: isto mesto na strani, kot si ga zapustil
  useEffect(() => {
    const y = pomiki.current[pogled];
    if (y !== undefined) requestAnimationFrame(() => window.scrollTo({ top: y }));
  }, [pogled]);
  // Po zaprtju okna: če zadnja vrstica ni vidna, se seznam pomakne do nje
  const odprto = pot.length > 0;
  useEffect(() => {
    if (odprto) return;
    const el = [...document.querySelectorAll<HTMLElement>("[data-zadnja]")].find((x) => x.offsetParent !== null);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center" });
  }, [odprto]);

  // Primerjava iz iskanja: če so med zadetki končni izdelki, se primerjajo samo ti (peč s pečjo, ne s ploščo)
  // Primerjajo se samo kosovnice ISTEGA klasifikata: končni izdelki 100, če sta vsaj dva, sicer najštevilčnejši klasifikat
  const klasPrimerjave = useMemo(() => {
    const n = new Map<string, number>();
    for (const k of izbrane) n.set(k.klasifikat ?? "", (n.get(k.klasifikat ?? "") ?? 0) + 1);
    if ((n.get("100") ?? 0) >= 2) return "100";
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "100";
  }, [izbrane]);
  const zadetkiPrimerjave = useMemo(() => izbrane.filter((k) => (k.klasifikat ?? "") === klasPrimerjave), [izbrane, klasPrimerjave]);
  const sifrePrimerjave = useMemo(() => zadetkiPrimerjave.map((k) => k.sifra), [zadetkiPrimerjave]);
  const filtriOpis = [
    f.vrste.length ? `vrsta ${f.vrste.join(", ")}` : null,
    f.modeli.length ? `model ${f.modeli.join(", ")}` : null,
    f.druzine.length ? `družina ${f.druzine.join(", ")}` : null,
    f.klasifikati.length ? `klasifikat ${f.klasifikati.join(", ")}` : null,
    f.status === "aktivni" ? "samo aktivne" : null,
  ].filter(Boolean);
  const opisPrimerjave = izbor ? (
    <>
      Primerjam <b>{Math.min(sifrePrimerjave.length, NAJVEC_STOLPCEV)}</b> kosovnic klasifikata <b>{klasPrimerjave || "brez"}</b>
      {KLASIFIKATI[klasPrimerjave] ? ` (${KLASIFIKATI[klasPrimerjave].toLowerCase()})` : ""}, najdenih z iskanjem
      {f.iskanje.trim() && <> »<b>{f.iskanje.trim()}</b>«</>}
      {filtriOpis.length > 0 && <> in filtri: {filtriOpis.join(" · ")}</>}.
      {izbrane.length > zadetkiPrimerjave.length && (
        <> Primerja se samo isti klasifikat - {izbrane.length - zadetkiPrimerjave.length} zadetkov drugih klasifikatov (npr. osnove, vrata) ni zraven; izberi jih s filtrom Klasifikat.</>
      )}{" "}
      Kaj primerjaš, spremeniš z iskanjem in filtri zgoraj.
    </>
  ) : null;

  return (
    <OgledCtx.Provider value={ogled}>
      {napakaPreverjenih && <WarningText>{napakaPreverjenih}</WarningText>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {(Object.keys(SKUPINE) as Skupina[]).map((s) => {
          const n = brezSkupine.filter((u) => PRAVILA[u.koda].skupina === s);
          const aktivna = f.skupine.includes(s);
          return (
            <FilterKartica
              key={s}
              aktivna={aktivna}
              onClick={() => spremeni({ skupine: aktivna ? f.skupine.filter((x) => x !== s) : [...f.skupine, s] })}
              hint={`${aktivna ? "Skrij" : "Pokaži"} ugotovitve: ${SKUPINE[s].opis.toLowerCase()}`}
              barva={BARVA_SKUPINE[s]}
              naslov={SKUPINE[s].naslov}
              podnaslov={`${formatNum(n.length)} ugotovitev · ${formatNum(new Set(n.map((u) => u.kosovnica)).size)} kosovnic`}
            />
          );
        })}
      </div>

      <div>
        <Zavihki
          label="Pogled analize"
          value={pogled}
          onChange={zamenjajPogled}
          zavihki={[
            { koda: "kosovnice", label: "Po kosovnicah", hint: "Kosovnice z ugotovitvami, klik odpre podrobnosti", icon: ListTree },
            { koda: "ugotovitve", label: "Vse ugotovitve", hint: "Seznam vseh ugotovitev za izbrane filtre", icon: ScanSearch },
            { koda: "plan", label: "Plan popravkov", hint: "Kosovnice z ugotovitvami v nalogih na delovnem planu, po roku", icon: CalendarClock },
            { koda: "primerjava", label: "Primerjava", hint: "Primerjaj izbrane kosovnice med seboj", icon: GitCompareArrows },
            { koda: "pravila", label: "Pravila razvoja", hint: "Pravila, shranjena s »Popravi povsod«, in seznam popravkov za ERP", icon: BookCheck },
          ]}
        />
        <section className="fp-card flex min-w-0 flex-col gap-3 rounded-tl-none p-3 sm:p-4">
          <FilterVrstica>
            <FilterIskanje
              label="Kosovnice"
              value={f.iskanje}
              onChange={(v) => spremeni({ iskanje: v })}
              placeholder="npr. HTB NEW peč, 100-601"
              hint="Izberi kosovnice po šifri ali nazivu - vse besede morajo biti v šifri ali nazivu kosovnice"
              className="w-full sm:w-80"
            />
            <FilterPreklopnik
              label="Obseg"
              value={f.obseg}
              onChange={(v) => spremeni({ obseg: v })}
              info={
                <>
                  <b>Z vsemi sestavi:</b> pri iskanju so prikazane tudi ugotovitve v sestavih, zvarjencih in polizdelkih, ki so v najdenih kosovnicah (npr. osnova v podstavku).
                  <br />
                  <b>Samo najdene:</b> samo ugotovitve, ki so neposredno v najdenih kosovnicah. Brez iskanja sta oba enaka (vse kosovnice).
                </>
              }
              options={[
                { value: "sestavi", label: "Z vsemi sestavi", hint: "Vključi tudi sestave v najdenih kosovnicah" },
                { value: "kosovnice", label: "Samo najdene", hint: "Samo najdene kosovnice, brez njihovih sestavov" },
              ]}
            />
            <FilterPreklopnik
              label="Status kosovnice"
              value={f.status}
              onChange={(v) => spremeni({ status: v })}
              options={[
                { value: "aktivni", label: "Aktivne", hint: "Samo kosovnice aktivnih identov" },
                { value: "vsi", label: "Vse", hint: "Tudi neaktivne in izločene kosovnice" },
              ]}
            />
            <MultiSelect
              label="Vrsta izdelka"
              hint="Končni izdelki po kratici iz šifranta (OC = peč konvekcijska ...)"
              options={moznosti.vrste}
              value={f.vrste}
              onChange={(v) => spremeni({ vrste: v })}
              info="Filtri Vrsta, Model in Družina izberejo končne izdelke (100, 110, 111) po šifrantu identov. Različice brez podatka (npr. 100-301.2001) ga dobijo iz osnovne šifre (100-301). Pri obsegu »Z vsemi sestavi« so zraven tudi sestavi v njih."
            />
            <MultiSelect label="Model" hint="Končni izdelki po modelu (HTB, FBM, FD ...)" options={moznosti.modeli} value={f.modeli} onChange={(v) => spremeni({ modeli: v })} />
            <MultiSelect label="Družina" hint="Končni izdelki po družini (A, B, C, D)" options={moznosti.druzine} value={f.druzine} onChange={(v) => spremeni({ druzine: v })} />
            <MultiSelect
              label="Klasifikat"
              hint="Izberi vrsto kosovnic po klasifikatu"
              options={Object.keys(KLASIFIKATI)}
              oznaka={(o) => `${o} · ${KLASIFIKATI[o]}`}
              value={f.klasifikati}
              onChange={(v) => spremeni({ klasifikati: v })}
            />
            <MultiSelect
              label="Resnost"
              hint="Prikaži samo izbrane resnosti"
              options={Object.keys(RESNOST)}
              oznaka={(o) => RESNOST[o as Resnost].naslov}
              value={f.resnosti}
              onChange={(v) => spremeni({ resnosti: v })}
            />
            <MultiSelect
              label="Pravila"
              hint="Izberi, katera pravila se preverjajo"
              options={Object.keys(PRAVILA)}
              oznaka={(o) => `${SKUPINE[PRAVILA[o as KodaPravila].skupina].naslov} · ${PRAVILA[o as KodaPravila].naslov}`}
              value={f.pravila}
              onChange={(v) => spremeni({ pravila: v })}
              prazno="Nobeno pravilo"
              info={
                <>
                  Pravilo, ki ni izbrano, se ne prikaže nikjer (kartice, tabele, izvoz). Privzeto je izklopljeno samo »Polizdelek 096 brez materiala« - pri pločevinastih delih je to
                  pogosto namerno (~1.700 primerov). Opisi pravil: {PRAVILA_OPIS}
                </>
              }
            />
            <FilterPreklopnik
              label="Ugotovitve"
              value={f.preverjanje}
              onChange={(v) => spremeni({ preverjanje: v })}
              info="Ugotovitev, ki si jo preveril in ni napaka (npr. del za HV-B se res uporablja v HV-C), označi z »Ni napaka« pod opisom - z opombo, za to kosovnico ali povsod. Takšna se ne prikazuje več (kartice, tabele, plan popravkov, izvoz); tu jo lahko pokažeš in razveljaviš."
              options={[
                { value: "odprte", label: "Odprte", hint: "Brez ugotovitev, označenih »Ni napaka«" },
                { value: "ni_napaka", label: "Ni napaka", hint: "Samo ugotovitve, ki jih je razvoj označil »Ni napaka«", stevilo: steviloNiNapaka },
                { value: "vse", label: "Vse", hint: "Odprte in označene »Ni napaka«" },
              ]}
            />
            <div className="flex items-end gap-2">
              <Button variant="neutral" icon={RotateCcw} hint="Ponastavi vse filtre analize" disabled={ponastavljeno} onClick={() => setF(PRIVZETO)}>
                Ponastavi filtre
              </Button>
            </div>
            {pogled !== "primerjava" && pogled !== "plan" && pogled !== "pravila" && <div className="ml-auto">
              <Izvoz
                spomin="razvoj-analiza"
                formati={[
                  {
                    koda: "xlsx",
                    label: "Excel (.xlsx)",
                    hint: "Prenesi ugotovitve in kosovnice v Excel",
                    akcija: () => izvozi(baza, uporaba, ugotovitve, poKosovnici, f.iskanje),
                  },
                ]}
              />
            </div>}
          </FilterVrstica>
          {izbor && (pogled === "kosovnice" || pogled === "ugotovitve") && (
            <p className="text-xs text-ink-500">
              Najdenih kosovnic: <b>{formatNum(izbrane.length)}</b>
              {f.obseg === "sestavi" && obseg.size > izbrane.length && <> · s sestavi v njih: <b>{formatNum(obseg.size)}</b></>} · ugotovitev: <b>{formatNum(ugotovitve.length)}</b>
            </p>
          )}

          {/* Zavihki ostanejo naloženi (skriti): razvrstitev, razprte vrstice in mesto na strani se ob vrnitvi ohranijo */}
          <div hidden={pogled !== "kosovnice"}>
            <TabelaKosovnic
              baza={baza}
              uporaba={uporaba}
              sorodne={podatki.sorodne}
              poKosovnici={poKosovnici}
              obseg={obseg}
              izbrane={izbor ? izbrane : null}
              zSestavi={f.obseg === "sestavi"}
              odpri={(s2, izvor) => (izvor ? odpriPrekoIzvora(izvor, s2) : odpriIzSeznama(s2))}
            />
          </div>
          {obiskani.has("ugotovitve") && (
            <div hidden={pogled !== "ugotovitve"}>
              <TabelaUgotovitev baza={baza} uporaba={uporaba} ugotovitve={ugotovitve} odpri={odpriIzSeznama} odpriPrekoIzvora={odpriPrekoIzvora} primerjaj={primerjajVOknu} />
            </div>
          )}
          {obiskani.has("plan") && (
            <div hidden={pogled !== "plan"}>
              <PlanPopravkov baza={baza} poKosovnici={poKosovniciPlan} zSestavi={f.obseg === "sestavi"} odpri={(s2) => odpriIzSeznama(s2)} />
            </div>
          )}
          {obiskani.has("pravila") && (
            <div hidden={pogled !== "pravila"}>
              <SeznamPravil baza={baza} odpri={(s2) => odpriIzSeznama(s2)} />
            </div>
          )}
          {obiskani.has("primerjava") && (
            <div hidden={pogled !== "primerjava"}>
              <Primerjava baza={baza} sifre={sifrePrimerjave} opis={opisPrimerjave} odpri={(s2) => odpriIzSeznama(s2)} brezIskanja={!izbor} naslovIzvoza={f.iskanje || "iskanje"} />
            </div>
          )}
        </section>
      </div>

      {pot.length > 0 && (
        <OknoPregleda
          podatki={podatki}
          pot={pot}
          izvor={IME_POGLEDA[pogled]}
          vse={vse.filter((u) => f.pravila.includes(u.koda))}
          vidne={ugotovitve}
          skoci={(i) => setPot((p) => p.slice(0, i + 1))}
          zapri={() => setPot([])}
          odpri={odpriVOknu}
          primerjaj={primerjajVOknu}
        />
      )}
    </OgledCtx.Provider>
  );
}

const PRAVILA_OPIS = (
  <span className="mt-1 block space-y-1">
    {(Object.keys(PRAVILA) as KodaPravila[]).map((k) => (
      <span key={k} className="block">
        <b>{PRAVILA[k].naslov}</b> - {PRAVILA[k].opis}
      </span>
    ))}
  </span>
);

// =====================================================================
// PO KOSOVNICAH
// =====================================================================

type VrsticaKos = {
  k: Kosovnica;
  status: string;
  uporaba: number;
  sorodnih: number;
  napake: number;
  opozorila: number;
  namigi: number;
  /** Sestavi v kosovnici, ki imajo ugotovitve (samo pri iskanju z obsegom "z vsemi sestavi"). */
  sestavi: { sifra: string; u: Ugotovitev[] }[];
  vSestavih: number;
};

const stej = (u: Ugotovitev[], r: Resnost) => u.filter((x) => x.resnost === r).length;

function TabelaKosovnic({
  baza,
  uporaba,
  sorodne,
  poKosovnici,
  obseg,
  izbrane,
  zSestavi,
  odpri,
}: {
  baza: Baza;
  uporaba: Map<string, number>;
  sorodne: BazaRazvoja["sorodne"];
  poKosovnici: Map<string, Ugotovitev[]>;
  obseg: Set<string>;
  /** Najdene kosovnice (iskanje ali filter izdelkov); null = brez izbora - vse kosovnice z ugotovitvami. */
  izbrane: Kosovnica[] | null;
  zSestavi: boolean;
  /** izvor = kosovnica vrstice, kadar se odpre njen sestav (pot v oknu: kosovnica → sestav). */
  odpri: (s: string, izvor?: string) => void;
}) {
  const [tudiBrez, setTudiBrez] = useState(false);
  const vrsticaOgleda = useVrsticaOgleda();
  const [razprte, setRazprte] = useState<Set<string>>(new Set());
  const vrstice = useMemo<VrsticaKos[]>(() => {
    // Pri izboru so vrstice najdene kosovnice (tudi brez ugotovitev), sestavi so pod njimi; brez izbora vse z ugotovitvami
    const osnova = izbrane ?? [...obseg].map((s) => baza.kosovnice.get(s)!).filter((k) => k && (tudiBrez || poKosovnici.has(k.sifra)));
    return osnova.map((k) => {
      const u = poKosovnici.get(k.sifra) ?? [];
      const sestavi: VrsticaKos["sestavi"] = [];
      if (izbrane && zSestavi) {
        const pod = new Set<string>();
        sestaviPod(baza, k.sifra, pod);
        for (const s of pod) {
          const us = poKosovnici.get(s);
          if (us?.length) sestavi.push({ sifra: s, u: us });
        }
        sestavi.sort((a, b) => stej(b.u, "napaka") - stej(a.u, "napaka") || b.u.length - a.u.length);
      }
      return {
        k,
        status: baza.identi.get(k.sifra)?.status ?? "",
        uporaba: uporaba.get(k.sifra) ?? 0,
        sorodnih: sorodne.get(k.sifra)?.length ?? 0,
        napake: stej(u, "napaka"),
        opozorila: stej(u, "opozorilo"),
        namigi: stej(u, "namig"),
        sestavi,
        vSestavih: sestavi.reduce((n, s) => n + s.u.length, 0),
      };
    });
  }, [baza, obseg, izbrane, zSestavi, poKosovnici, uporaba, sorodne, tudiBrez]);
  const privzeto = useMemo(
    () => (izbrane ? [...vrstice].sort((a, b) => a.k.naziv.localeCompare(b.k.naziv, "sl")) : [...vrstice].sort((a, b) => b.napake - a.napake || b.opozorila - a.opozorila || b.uporaba - a.uporaba)),
    [vrstice, izbrane],
  );
  const sort = useRazvrscanje<VrsticaKos, "sifra" | "naziv" | "klas" | "status" | "komp" | "uporaba" | "sor" | "nap" | "opo" | "nam" | "ses">({
    sifra: (r) => r.k.sifra,
    naziv: (r) => r.k.naziv,
    klas: (r) => r.k.klasifikat,
    status: (r) => r.status,
    komp: (r) => r.k.komponente.length,
    uporaba: (r) => r.uporaba,
    sor: (r) => r.sorodnih,
    nap: (r) => r.napake,
    opo: (r) => r.opozorila,
    nam: (r) => r.namigi,
    ses: (r) => r.vSestavih,
  });
  const prikaz = sort.razvrsti(privzeto);
  const preklopi = (s: string) => setRazprte((r) => { const n = new Set(r); if (n.has(s)) n.delete(s); else n.add(s); return n; });
  const stolpcev = izbrane && zSestavi ? 11 : 10;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        {izbrane ? (
          <span className="text-xs text-ink-500">
            Prikazane so vse najdene kosovnice, tudi brez ugotovitev.{zSestavi && " Ugotovitve v njihovih sestavih (vrata, plošča elektro ...) so v stolpcu »V sestavih« - klik na puščico jih razpre."}
          </span>
        ) : (
          <FilterCheckbox label="Pokaži tudi kosovnice brez ugotovitev" checked={tudiBrez} onChange={setTudiBrez} hint="Prikaži tudi kosovnice brez ugotovitev" />
        )}
        <span className="ml-auto text-xs text-ink-500">{formatNum(vrstice.length)} kosovnic{vrstice.length > NAJVEC_VRSTIC && ` · prikazanih prvih ${NAJVEC_VRSTIC} - zoži iskanje ali izvozi v Excel`}</span>
      </div>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="sifra">Kosovnica</SortTh>
              <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
              <SortTh sort={sort} kljuc="klas">Klas.</SortTh>
              <SortTh sort={sort} kljuc="status">Status</SortTh>
              <SortTh sort={sort} kljuc="komp" desno hint="Število neposrednih komponent">Komp.</SortTh>
              <SortTh sort={sort} kljuc="uporaba" desno hint="V koliko končnih izdelkih je kosovnica">V izdelkih</SortTh>
              <SortTh sort={sort} kljuc="sor" desno hint="Sorodne kosovnice (≥ 60 % skupnih komponent)">Sorodnih</SortTh>
              <SortTh sort={sort} kljuc="nap" desno hint="Napake v sami kosovnici">Napake</SortTh>
              <SortTh sort={sort} kljuc="opo" desno hint="Opozorila v sami kosovnici">Opozorila</SortTh>
              <SortTh sort={sort} kljuc="nam" desno hint="Namigi v sami kosovnici">Namigi</SortTh>
              {izbrane && zSestavi && (
                <SortTh sort={sort} kljuc="ses" desno hint="Ugotovitve v sestavih te kosovnice (vrata, osnova, plošča ...)">
                  V sestavih
                </SortTh>
              )}
            </tr>
          </thead>
          <tbody>
            {prikaz.slice(0, NAJVEC_VRSTIC).map((r) => {
              const odprta = razprte.has(r.k.sifra);
              const og = vrsticaOgleda(r.k.sifra);
              return (
                <Fragment key={r.k.sifra}>
                  <tr className={`cursor-pointer ${og.razred}`} {...og.atributi} onClick={() => odpri(r.k.sifra)} title="Odpri kosovnico in njene ugotovitve">
                    <td className="font-mono text-xs whitespace-nowrap">
                      <OznakaOgleda sifra={r.k.sifra} />
                      {r.k.sifra}
                    </td>
                    <td className="min-w-64 font-semibold">{r.k.naziv}</td>
                    <td className="font-mono text-xs">{r.k.klasifikat}</td>
                    <td className={`text-xs whitespace-nowrap ${jeAktiven(r.status) ? "text-ink-600" : "font-semibold text-nok-600"}`}>{r.status || "—"}</td>
                    <td className="text-right tabular-nums">{r.k.komponente.length}</td>
                    <td className="text-right tabular-nums">{r.uporaba || ""}</td>
                    <td className="text-right tabular-nums">{r.sorodnih || ""}</td>
                    <td className="text-right tabular-nums font-bold text-nok-600">{r.napake || ""}</td>
                    <td className="text-right tabular-nums font-bold text-warn-700">{r.opozorila || ""}</td>
                    <td className="text-right tabular-nums text-ink-500">{r.namigi || ""}</td>
                    {izbrane && zSestavi && (
                      <td className="text-right whitespace-nowrap">
                        {r.vSestavih > 0 ? (
                          <button
                            type="button"
                            title={odprta ? "Skrij sestave z ugotovitvami" : `Pokaži ${r.sestavi.length} sestavov z ugotovitvami`}
                            onClick={(e) => {
                              e.stopPropagation();
                              preklopi(r.k.sifra);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-ink-300 px-2 py-0.5 text-xs font-semibold tabular-nums text-ink-700 hover:border-fines-500 hover:text-fines-600"
                          >
                            {r.vSestavih} v {r.sestavi.length}
                            {odprta ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          </button>
                        ) : (
                          <span className="text-xs text-ink-300">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                  {odprta &&
                    r.sestavi.map((s) => (
                      <tr key={`${r.k.sifra}>${s.sifra}`} className="cursor-pointer bg-ink-50/60 text-ink-700" onClick={() => odpri(s.sifra, r.k.sifra)} title="Odpri sestav in njegove ugotovitve">
                        <td className="whitespace-nowrap pl-6 font-mono text-xs">
                          ↳ <OznakaOgleda sifra={s.sifra} />
                          {s.sifra}
                        </td>
                        <td colSpan={6}>{baza.kosovnice.get(s.sifra)?.naziv}</td>
                        <td className="text-right tabular-nums font-bold text-nok-600">{stej(s.u, "napaka") || ""}</td>
                        <td className="text-right tabular-nums font-bold text-warn-700">{stej(s.u, "opozorilo") || ""}</td>
                        <td className="text-right tabular-nums text-ink-500">{stej(s.u, "namig") || ""}</td>
                        <td className="text-right text-xs text-ink-500">sestav</td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}
            {!prikaz.length && (
              <tr>
                <td colSpan={stolpcev} className="p-4 text-center text-ink-500">
                  {izbrane ? "Ni kosovnic za to iskanje." : "Ni kosovnic z ugotovitvami za izbrane filtre."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TabelaOkvir>
    </div>
  );
}

// =====================================================================
// VSE UGOTOVITVE
// =====================================================================

type KljucU = "res" | "kos" | "knaziv" | "pravilo" | "komp" | "kompNaziv" | "opis" | "uporaba";

function TabelaUgotovitev({
  baza,
  uporaba,
  ugotovitve,
  odpri,
  odpriPrekoIzvora,
  primerjaj,
}: {
  baza: Baza;
  uporaba: Map<string, number>;
  ugotovitve: Ugotovitev[];
  odpri: (s: string, ugotovitev?: string) => void;
  odpriPrekoIzvora: (izvor: string, s: string, ugotovitev?: string) => void;
  primerjaj: (naslov: string, sifre: string[]) => void;
}) {
  const [odprti, setOdprti] = useState<Set<string>>(new Set());
  const vrsticaOgleda = useVrsticaOgleda();
  const sort = useRazvrscanje<Ugotovitev, KljucU>({
    res: (u) => RESNOST[u.resnost].red,
    kos: (u) => u.kosovnica,
    knaziv: (u) => baza.kosovnice.get(u.kosovnica)?.naziv,
    pravilo: (u) => PRAVILA[u.koda].naslov,
    komp: (u) => u.komponenta,
    kompNaziv: (u) => u.komponentaNaziv,
    opis: (u) => u.opis,
    uporaba: (u) => uporaba.get(u.kosovnica) ?? 0,
  });
  const privzeto = useMemo(() => [...ugotovitve].sort((a, b) => RESNOST[a.resnost].red - RESNOST[b.resnost].red || (uporaba.get(b.kosovnica) ?? 0) - (uporaba.get(a.kosovnica) ?? 0)), [ugotovitve, uporaba]);
  const prikaz = sort.razvrsti(privzeto);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-right text-xs text-ink-500">
        {formatNum(ugotovitve.length)} ugotovitev{ugotovitve.length > NAJVEC_VRSTIC && ` · prikazanih prvih ${NAJVEC_VRSTIC} - zoži iskanje ali izvozi v Excel`}
      </span>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="res">Resnost</SortTh>
              <SortTh sort={sort} kljuc="kos" referenca>Kosovnica</SortTh>
              <SortTh sort={sort} kljuc="knaziv">Naziv kosovnice</SortTh>
              <SortTh sort={sort} kljuc="pravilo">Pravilo</SortTh>
              <SortTh sort={sort} kljuc="komp">Komponenta</SortTh>
              <SortTh sort={sort} kljuc="kompNaziv">Naziv komponente</SortTh>
              <SortTh sort={sort} kljuc="opis">Opis in zakaj</SortTh>
              <SortTh sort={sort} kljuc="uporaba" desno hint="V koliko končnih izdelkih je kosovnica">V izdelkih</SortTh>
            </tr>
          </thead>
          <tbody>
            {prikaz.slice(0, NAJVEC_VRSTIC).map((u) => {
              const og = vrsticaOgleda(u.kosovnica, u.id);
              return (
              <Fragment key={u.id}>
                <tr className={`cursor-pointer align-top ${og.razred}`} {...og.atributi} onClick={() => odpri(u.kosovnica, u.id)} title="Odpri kosovnico s to ugotovitvijo">
                  <td>
                    <ZnackaResnosti resnost={u.resnost} />
                  </td>
                  <td className="font-mono text-xs whitespace-nowrap">
                    <OznakaOgleda sifra={u.kosovnica} />
                    {u.kosovnica}
                  </td>
                  <td className="min-w-56">{baza.kosovnice.get(u.kosovnica)?.naziv}</td>
                  <td className="whitespace-nowrap font-semibold">{PRAVILA[u.koda].naslov}</td>
                  <td className="font-mono text-xs whitespace-nowrap">{u.komponenta}</td>
                  <td className="min-w-48">{u.komponentaNaziv}</td>
                  <td className="min-w-64">
                    {u.opis}
                    {u.pojasnilo && <span className="block text-xs text-ink-500">{u.pojasnilo}</span>}
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      {(u.dokazi || u.nalogi || u.par) && <GumbDokazi u={u} odprt={odprti.has(u.id)} preklopi={() => setOdprti((o) => preklopiV(o, u.id))} />}
                      <GumbPopraviPovsod u={u} />
                      <GumbNiNapaka u={u} />
                    </span>
                  </td>
                  <td className="text-right tabular-nums">{uporaba.get(u.kosovnica) || ""}</td>
                </tr>
                {(u.dokazi || u.nalogi || u.par) && odprti.has(u.id) && (
                  <tr className="bg-ink-50/60">
                    <td colSpan={8} className="!p-3">
                      {u.par ? <DokaziPara baza={baza} u={u} odpri={(x) => odpriPrekoIzvora(u.kosovnica, x, u.id)} primerjaj={primerjaj} /> : u.nalogi ? <DokaziPorabe u={u} /> : <DokaziSorodnih baza={baza} u={u} odpri={(x) => odpriPrekoIzvora(u.kosovnica, x, u.id)} primerjaj={primerjaj} />}
                    </td>
                  </tr>
                )}
              </Fragment>
              );
            })}
            {!prikaz.length && (
              <tr>
                <td colSpan={8} className="p-4 text-center text-ink-500">
                  Ni ugotovitev za izbrane filtre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TabelaOkvir>
    </div>
  );
}

// =====================================================================
// PRIMERJAVA (matrika komponente × kosovnice)
// =====================================================================

type VrsticaPrim = { sifra: string; naziv: string; kol: (number | null)[]; imajo: number; moda: number | null; razlika: boolean };

function Primerjava({
  baza,
  sifre,
  opis,
  odpri,
  brezIskanja = false,
  vOknu = false,
  poudari,
  naslovIzvoza,
}: {
  baza: Baza;
  sifre: string[];
  /** Kaj se primerja in od kod (iskanje + filtri ali kosovnica s sorodnimi) - vedno viden nad matriko. */
  opis: ReactNode;
  odpri: (s: string) => void;
  brezIskanja?: boolean;
  /** V oknu pregleda: brez celega zaslona, višina po oknu. */
  vOknu?: boolean;
  /** Stolpec, ki je izvor primerjave (poudarjen). */
  poudari?: string;
  naslovIzvoza: string;
}) {
  const [nacin, setNacin] = useState<NacinPrimerjave>("neposredno");
  const [samoRazlike, setSamoRazlike] = useState(true);
  const [iskanjeKomp, setIskanjeKomp] = useState("");
  const privzetiFiltri = nacin === "neposredno" && samoRazlike && !iskanjeKomp;
  const [celZaslon, setCelZaslon] = useState(false);
  useEsc(celZaslon, () => setCelZaslon(false));
  const stolpci = sifre.slice(0, NAJVEC_STOLPCEV);
  const vrstice = useMemo<VrsticaPrim[]>(() => {
    const kolicine = stolpci.map((s) => {
      if (nacin === "kosi") return razvijDoKosov(baza, s);
      const m = new Map<string, number>();
      for (const p of baza.kosovnice.get(s)?.komponente ?? []) m.set(p.sifra, (m.get(p.sifra) ?? 0) + p.kolicina);
      return m;
    });
    const nazivi = new Map<string, string>();
    for (const s of stolpci) for (const p of baza.kosovnice.get(s)?.komponente ?? []) nazivi.set(p.sifra, p.naziv);
    const vse = new Set(kolicine.flatMap((m) => [...m.keys()]));
    return [...vse].map((sifra) => {
      const kol = kolicine.map((m) => {
        const v = m.get(sifra);
        return v === undefined ? null : Math.round(v * 1e6) / 1e6;
      });
      const prisotne = kol.filter((k): k is number => k !== null);
      const pog = new Map<number, number>();
      for (const k of prisotne) pog.set(k, (pog.get(k) ?? 0) + 1);
      const moda = [...pog].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return {
        sifra,
        naziv: nazivi.get(sifra) ?? baza.identi.get(sifra)?.naziv ?? sifra,
        kol,
        imajo: prisotne.length,
        moda,
        razlika: prisotne.length !== kol.length || pog.size > 1,
      };
    });
  }, [baza, stolpci, nacin]);

  const vrednosti: Record<string, (r: VrsticaPrim) => string | number | null> = {
    sifra: (r) => r.sifra,
    naziv: (r) => r.naziv,
    imajo: (r) => r.imajo,
  };
  stolpci.forEach((s, i) => (vrednosti[`k${i}`] = (r: VrsticaPrim) => r.kol[i]));
  const sort = useRazvrscanje<VrsticaPrim, string>(vrednosti);
  const filtrirane = vrstice.filter((r) => (!samoRazlike || r.razlika) && ujemaIskanje(iskanjeKomp, [r.sifra, r.naziv, baza.identi.get(r.sifra)?.risp_sifra]));
  // Zadetki iskanja, ki so skriti, ker so povsod enaki
  const skritiEnaki = iskanjeKomp.trim() && samoRazlike ? vrstice.filter((r) => !r.razlika && ujemaIskanje(iskanjeKomp, [r.sifra, r.naziv, baza.identi.get(r.sifra)?.risp_sifra])).length : 0;
  const privzeto = useMemo(() => [...filtrirane].sort((a, b) => b.imajo - a.imajo || a.sifra.localeCompare(b.sifra)), [filtrirane]);
  const prikaz = sort.razvrsti(privzeto);

  if (brezIskanja)
    return (
      <p className="p-4 text-center text-sm text-ink-500">
        Vpiši iskanje kosovnic zgoraj (npr. »podstavek FD-86«) - primerjajo se najdene kosovnice. Primerjavo ene kosovnice s sorodnimi odpreš v njenih podrobnostih (»Primerjaj s sorodnimi«).
      </p>
    );
  if (stolpci.length < 2) return <p className="p-4 text-center text-sm text-ink-500">Za primerjavo sta potrebni vsaj dve kosovnici - razširi iskanje.</p>;

  const celica = (r: VrsticaPrim, k: number | null) => {
    if (k === null) return r.imajo >= stolpci.length * 0.6 ? "bg-nok-50 text-nok-600 font-bold" : "text-ink-300";
    if (r.moda !== null && k !== r.moda && r.imajo >= 3) return "bg-warn-50 text-warn-700 font-bold";
    return "";
  };

  const vsebina = (
    <>
      {opis && <div className="rounded-lg border border-fines-500 bg-fines-50 px-3 py-2 text-sm text-ink-800">{opis}</div>}
      <FilterVrstica>
        <FilterPreklopnik
          label="Komponente"
          value={nacin}
          onChange={setNacin}
          options={[
            { value: "neposredno", label: "Neposredne", hint: "Primerjaj neposredne komponente kosovnic" },
            { value: "kosi", label: "Razvito do kosov", hint: "Primerjaj vse kose, sešteto čez sestave" },
          ]}
        />
        <FilterIskanje
          label="Komponenta"
          value={iskanjeKomp}
          onChange={setIskanjeKomp}
          placeholder="Šifra, naziv, RISP ..."
          hint="Pokaži samo komponente, ki ustrezajo šifri ali nazivu"
          className="w-full sm:w-64"
        />
        <FilterCheckbox label="Samo razlike" checked={samoRazlike} onChange={setSamoRazlike} hint="Skrij komponente, ki so povsod enake" />
        <div className="flex items-end">
          <Button
            variant="neutral"
            icon={RotateCcw}
            hint="Ponastavi filtre primerjave"
            disabled={privzetiFiltri}
            onClick={() => {
              setNacin("neposredno");
              setSamoRazlike(true);
              setIskanjeKomp("");
            }}
          >
            Ponastavi filtre
          </Button>
        </div>
        <span className="ml-auto self-end text-xs text-ink-500">
          {stolpci.length} kosovnic · {formatNum(prikaz.length)} komponent
          {sifre.length > NAJVEC_STOLPCEV && ` · prikazanih prvih ${NAJVEC_STOLPCEV} od ${sifre.length} kosovnic - zoži iskanje`}
        </span>
        {!vOknu && <FilterPolje label="Prikaz">
          <Button
            variant="neutral"
            icon={celZaslon ? Minimize2 : Maximize2}
            hint={celZaslon ? "Nazaj na stran (Esc)" : "Odpri matriko čez cel zaslon"}
            onClick={() => setCelZaslon((x) => !x)}
          >
            {celZaslon ? "Zapri cel zaslon" : "Cel zaslon"}
          </Button>
        </FilterPolje>}
        <Izvoz
          spomin="razvoj-primerjava"
          formati={[
            {
              koda: "xlsx",
              label: "Excel (.xlsx)",
              hint: "Prenesi prikazano primerjavo kosovnic v Excel",
              akcija: () =>
                prenesiExcel(
                  [
                    {
                      ime: "Primerjava",
                      vrstice: [["Komponenta", "Naziv", "Ima", ...stolpci], ["", "Naziv kosovnice", "", ...stolpci.map((s) => baza.kosovnice.get(s)?.naziv ?? "")], ...prikaz.map((r) => [r.sifra, r.naziv, r.imajo, ...r.kol])],
                      sirine: [16, 50, 6, ...stolpci.map(() => 14)],
                    },
                  ],
                  `Primerjava kosovnic ${naslovIzvoza}`,
                ),
            },
          ]}
        />
      </FilterVrstica>
      <div className="flex flex-wrap gap-3 text-xs text-ink-600">
        <span className="inline-flex items-center gap-1">
          <span className="h-3 w-3 rounded bg-nok-50 ring-1 ring-nok-500" /> manjka, čeprav jo ima vsaj 60 % kosovnic
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-3 w-3 rounded bg-warn-50 ring-1 ring-warn-500" /> drugačna količina kot pri večini
        </span>
        <span>· komponenta in naziv ostaneta vidna ob drsenju v desno, glava z nazivi kosovnic ob drsenju navzdol</span>
      </div>
      {/* Matrika ima lasten drsnik, visok kot zaslon: oba robova sta vedno dosegljiva */}
      <TabelaDrsnik className={`overflow-auto rounded-lg border border-ink-200 ${celZaslon ? "min-h-0 flex-1" : vOknu ? "min-h-0 flex-1" : "max-h-[calc(100dvh-9rem)]"}`}>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="naziv" referenca hint="Razvrsti po nazivu komponente">
                Komponenta
              </SortTh>
              <SortTh sort={sort} kljuc="imajo" desno hint="V koliko primerjanih kosovnicah je komponenta">
                Ima
              </SortTh>
              {stolpci.map((s, i) => (
                <SortTh key={s} sort={sort} kljuc={`k${i}`} desno hint={`${s} · ${baza.kosovnice.get(s)?.naziv ?? ""}${s === poudari ? " (izvor primerjave)" : ""} - razvrsti`}>
                  <span className={`flex w-28 flex-col items-end gap-0.5 text-right ${s === poudari ? "rounded border-2 border-fines-400 p-0.5" : ""}`}>
                    <span className="font-mono text-xs">{s}</span>
                    <span className="line-clamp-3 whitespace-normal text-[11px] font-normal leading-tight opacity-90">{baza.kosovnice.get(s)?.naziv}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      title={vOknu ? "Odpri kosovnico v tem oknu (Nazaj te vrne)" : "Odpri kosovnico"}
                      className="mt-0.5 inline-flex items-center gap-1 rounded border border-white/50 px-1.5 py-0.5 text-[11px] font-semibold hover:bg-white/15"
                      onClick={(e) => {
                        e.stopPropagation();
                        odpri(s);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.stopPropagation();
                          odpri(s);
                        }
                      }}
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden />
                      odpri
                    </span>
                  </span>
                </SortTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {prikaz.map((r) => (
              <tr key={r.sifra}>
                <td className="min-w-64 max-w-80">
                  <span className="block font-mono text-xs text-ink-500">{r.sifra}</span>
                  <span className="block leading-snug">{r.naziv}</span>
                </td>
                <td className="text-right tabular-nums text-ink-500">
                  {r.imajo}/{stolpci.length}
                </td>
                {r.kol.map((k, i) => (
                  <td key={i} className={`text-right tabular-nums ${celica(r, k)}`}>
                    {k === null ? "—" : formatNum(k)}
                  </td>
                ))}
              </tr>
            ))}
            {!prikaz.length && (
              <tr>
                <td colSpan={2 + stolpci.length} className="p-4 text-center text-ink-500">
                  {iskanjeKomp.trim()
                    ? skritiEnaki
                      ? `Ni zadetkov med razlikami - ${skritiEnaki} zadetkov je povsod enakih, izklopi »Samo razlike«.`
                      : "Ni komponent za to iskanje."
                    : "Ni razlik med izbranimi kosovnicami."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TabelaDrsnik>
    </>
  );

  if (celZaslon && typeof document !== "undefined")
    return createPortal(<div className="fixed inset-0 z-40 flex flex-col gap-2 bg-white p-3 sm:p-4">{vsebina}</div>, document.body);
  // V oknu: matrika zapolni preostanek višine - oba drsnika (desno in dol) sta vedno vidna
  return <div className={vOknu ? "flex min-h-0 min-w-0 flex-1 flex-col gap-2" : "flex flex-col gap-2"}>{vsebina}</div>;
}

// =====================================================================
// OKNO: KOSOVNICA (ugotovitve, sorodne, drevo)
// =====================================================================

function OknoPregleda({
  podatki,
  pot,
  izvor,
  vse,
  vidne,
  skoci,
  zapri,
  odpri,
  primerjaj,
}: {
  podatki: BazaRazvoja;
  pot: Plast[];
  /** Zavihek pod oknom - prvi člen poti. */
  izvor: string;
  vse: Ugotovitev[];
  /** Ugotovitve, vidne v seznamu (s filtri kartic, resnosti, »Ni napaka«). */
  vidne: Ugotovitev[];
  skoci: (i: number) => void;
  zapri: () => void;
  odpri: (s: string) => void;
  primerjaj: (naslov: string, sifre: string[]) => void;
}) {
  const { baza, sorodne } = podatki;
  const vrh = pot[pot.length - 1];
  const vrhRef = useRef<HTMLDivElement>(null);
  const dolzina = useRef(pot.length);
  // Nova / prejšnja plast: vsebina okna se začne na vrhu (ob odprtju ne - takrat se pokaže poudarjena ugotovitev)
  useEffect(() => {
    if (dolzina.current === pot.length) return;
    dolzina.current = pot.length;
    vrhRef.current?.scrollIntoView({ block: "start" });
  }, [pot.length]);
  const oznaka = (p: Plast) => (p.vrsta === "kosovnica" ? p.sifra : `Primerjava (${p.sifre.length})`);
  const naziv = (p: Plast) => (p.vrsta === "kosovnica" ? (baza.kosovnice.get(p.sifra)?.naziv ?? "") : p.naslov);
  const prejsnja = pot.length > 1 ? pot[pot.length - 2] : null;
  const sor = vrh.vrsta === "kosovnica" ? (sorodne.get(vrh.sifra) ?? []) : [];
  const kljuc = `${pot.length}-${oznaka(vrh)}`;
  return (
    <Modal
      open
      title={vrh.vrsta === "kosovnica" ? `${vrh.sifra} · ${naziv(vrh)}` : vrh.naslov}
      onClose={zapri}
      sirina={vrh.vrsta === "primerjava" ? "max-w-[min(96vw,110rem)]" : "max-w-6xl"}
      noga={
        <div className="flex flex-wrap items-center gap-2">
          {prejsnja && (
            <Button variant="neutral" icon={ArrowLeft} hint={`Nazaj na ${oznaka(prejsnja)}`} onClick={() => skoci(pot.length - 2)}>
              Nazaj na {oznaka(prejsnja)}
            </Button>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {vrh.vrsta === "kosovnica" && sor.length > 0 && (
              <Button
                variant="primary"
                icon={GitCompareArrows}
                hint="Primerjaj s sorodnimi - odpre se v tem oknu, Nazaj te vrne"
                onClick={() => primerjaj(`${vrh.sifra} in ${sor.length} sorodnih`, [vrh.sifra, ...sor.map((x) => x.sifra)])}
              >
                Primerjaj s sorodnimi
              </Button>
            )}
            <Button variant="neutral" hint={`Zapri in se vrni na seznam »${izvor}«`} onClick={zapri}>
              Zapri
            </Button>
          </div>
        </div>
      }
    >
      <div
        ref={vrhRef}
        className={vrh.vrsta === "primerjava" ? "flex h-[calc(100dvh-9.5rem)] min-h-0 min-w-0 flex-col gap-3 sm:h-[calc(85vh-9.5rem)]" : "flex flex-col gap-3"}
      >
        {/* Pot: kje si in kako si prišel sem - klik na člen te vrne tja */}
        <nav aria-label="Pot" className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            title={`Zapri okno in se vrni na seznam »${izvor}«`}
            onClick={zapri}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 font-semibold text-ink-700 hover:border-fines-500 hover:text-fines-600"
          >
            <ListTree className="h-3.5 w-3.5" />
            {izvor}
          </button>
          {pot.map((p, i) => {
            const zadnji = i === pot.length - 1;
            return (
              <Fragment key={i}>
                <ChevronRight className="h-3.5 w-3.5 text-ink-400" aria-hidden />
                {zadnji ? (
                  <span title={naziv(p)} className="inline-flex h-7 max-w-80 items-center gap-1 rounded-full border border-fines-500 bg-fines-50 px-2.5 font-semibold text-ink-900">
                    {p.vrsta === "primerjava" && <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />}
                    <span className="font-mono">{oznaka(p)}</span>
                    {p.vrsta === "kosovnica" && <span className="truncate font-normal">{naziv(p)}</span>}
                  </span>
                ) : (
                  <button
                    type="button"
                    title={`Nazaj na ${oznaka(p)} · ${naziv(p)}`}
                    onClick={() => skoci(i)}
                    className="inline-flex h-7 max-w-56 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-ink-700 hover:border-fines-500 hover:text-fines-600"
                  >
                    {p.vrsta === "primerjava" && <GitCompareArrows className="h-3.5 w-3.5 shrink-0" />}
                    <span className="font-mono">{oznaka(p)}</span>
                    {p.vrsta === "kosovnica" && <span className="truncate">{naziv(p)}</span>}
                  </button>
                )}
              </Fragment>
            );
          })}
        </nav>
        {vrh.vrsta === "kosovnica" ? (
          <VsebinaKosovnice
            key={kljuc}
            podatki={podatki}
            sifra={vrh.sifra}
            poudari={vrh.ugotovitev}
            ugotovitve={vse.filter((u) => u.kosovnica === vrh.sifra)}
            skrite={vse.filter((u) => u.kosovnica === vrh.sifra).length - vidne.filter((u) => u.kosovnica === vrh.sifra).length}
            vseUgotovitve={vse}
            odpri={odpri}
            primerjaj={primerjaj}
          />
        ) : (
          <Primerjava
            key={kljuc}
            baza={baza}
            sifre={vrh.sifre}
            vOknu
            poudari={vrh.sifre[0]}
            opis={
              <>
                Primerjam kosovnico <b>{vrh.sifre[0]}</b> (prvi stolpec, poudarjen) z <b>{vrh.sifre.length - 1}</b> sorodnimi - kosovnicami z vsaj 60 % skupnih komponent. Klik »odpri« v glavi stolpca odpre kosovnico v tem oknu; »Nazaj« te vrne sem.
              </>
            }
            odpri={odpri}
            naslovIzvoza={vrh.naslov}
          />
        )}
      </div>
    </Modal>
  );
}

function VsebinaKosovnice({
  podatki,
  sifra,
  poudari,
  ugotovitve,
  skrite,
  vseUgotovitve,
  odpri,
  primerjaj,
}: {
  podatki: BazaRazvoja;
  sifra: string;
  /** Ugotovitev, iz katere je bila kosovnica odprta - poudarjena in razprta. */
  poudari?: string;
  ugotovitve: Ugotovitev[];
  skrite: number;
  vseUgotovitve: Ugotovitev[];
  odpri: (s: string) => void;
  primerjaj: (naslov: string, sifre: string[]) => void;
}) {
  const { baza, sorodne, uporaba } = podatki;
  const [odprti, setOdprti] = useState<Set<string>>(() => {
    const p = poudari ? ugotovitve.find((u) => u.id === poudari && (u.dokazi || u.nalogi || u.par)) : undefined;
    return new Set(p ? [p.id] : ugotovitve.filter((u) => u.dokazi).slice(0, 1).map((u) => u.id));
  });
  const poudarjena = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    poudarjena.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const k = baza.kosovnice.get(sifra);
  const ident = baza.identi.get(sifra);
  const sor = sorodne.get(sifra) ?? [];
  const starsi = [...(baza.starsi.get(sifra) ?? [])];
  const sortU = useRazvrscanje<Ugotovitev, "res" | "pravilo" | "komp" | "opis">({
    res: (u) => RESNOST[u.resnost].red,
    pravilo: (u) => PRAVILA[u.koda].naslov,
    komp: (u) => u.komponenta,
    opis: (u) => u.opis,
  });
  if (!k) return <p className="text-sm text-ink-500">Kosovnice {sifra} ni v uvozu.</p>;
  return (
    <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Podatek oznaka="Status" vrednost={ident?.status ?? "ni v šifrantu"} rdece={!jeAktiven(ident?.status)} />
          <Podatek oznaka="Klasifikat · vrsta" vrednost={`${k.klasifikat ?? "—"} · ${k.vrsta ?? "—"}`} />
          <Podatek oznaka="Komponent" vrednost={String(k.komponente.length)} />
          <Podatek oznaka="V končnih izdelkih" vrednost={String(uporaba.get(sifra) ?? 0)} />
        </div>
        {!jeAktiven(ident?.status) && <WarningText>Kosovnica ni aktivna - preveri, ali jo je sploh treba popravljati.</WarningText>}

        <div>
          <h3 className="mb-1 text-sm font-bold">
            Ugotovitve ({ugotovitve.length})
            {skrite > 0 && <span className="ml-2 text-xs font-normal text-ink-500">vključno s {skrite} iz kartic, resnosti ali »Ni napaka«, ki so v seznamu skrite</span>}
          </h3>
          {ugotovitve.length ? (
            <TabelaDrsnik className="overflow-x-auto">
              <table className={TABELA}>
                <thead className="fp-thead">
                  <tr>
                    <SortTh sort={sortU} kljuc="res">Resnost</SortTh>
                    <SortTh sort={sortU} kljuc="pravilo">Pravilo</SortTh>
                    <SortTh sort={sortU} kljuc="komp">Komponenta</SortTh>
                    <SortTh sort={sortU} kljuc="opis">Opis in zakaj</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sortU.razvrsti(ugotovitve).map((u) => (
                    <Fragment key={u.id}>
                      <tr className={`align-top ${u.id === poudari ? "bg-fines-50 outline outline-2 -outline-offset-2 outline-fines-500" : ""}`} ref={u.id === poudari ? poudarjena : undefined}>
                        <td>
                          <ZnackaResnosti resnost={u.resnost} />
                        </td>
                        <td className="whitespace-nowrap font-semibold">{PRAVILA[u.koda].naslov}</td>
                        <td>
                          {u.komponenta && <span className="font-mono text-xs">{u.komponenta}</span>}
                          <span className="block">{u.komponentaNaziv}</span>
                        </td>
                        <td className="min-w-64">
                          {u.opis}
                          {u.pojasnilo && <span className="block text-xs text-ink-500">{u.pojasnilo}</span>}
                          <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      {(u.dokazi || u.nalogi || u.par) && <GumbDokazi u={u} odprt={odprti.has(u.id)} preklopi={() => setOdprti((o) => preklopiV(o, u.id))} />}
                      <GumbPopraviPovsod u={u} />
                      <GumbNiNapaka u={u} />
                    </span>
                        </td>
                      </tr>
                      {(u.dokazi || u.nalogi || u.par) && odprti.has(u.id) && (
                        <tr className="bg-ink-50/60">
                          <td colSpan={4} className="!p-3">
                            {u.par ? <DokaziPara baza={baza} u={u} odpri={odpri} primerjaj={primerjaj} /> : u.nalogi ? <DokaziPorabe u={u} /> : <DokaziSorodnih baza={baza} u={u} odpri={odpri} primerjaj={primerjaj} />}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </TabelaDrsnik>
          ) : (
            <p className="text-sm text-ok-600">Kosovnica nima ugotovitev (sestavi v njej imajo svoje - glej drevo).</p>
          )}
        </div>

        <div>
          <h3 className="mb-1 text-sm font-bold">Kosovnica (drevo) - oznake ugotovitev pri komponentah in sestavih</h3>
          <DrevoPregled baza={baza} koren={sifra} ugotovitve={vseUgotovitve} odpri={odpri} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-1 text-sm font-bold">Sorodne kosovnice ({sor.length})</h3>
            {sor.length ? (
              <ul className="flex flex-col divide-y divide-ink-100 rounded-lg border border-ink-200 text-sm">
                {sor.map((s) => (
                  <li key={s.sifra}>
                    <button type="button" title="Odpri sorodno kosovnico" onClick={() => odpri(s.sifra)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-ink-50">
                      <span className="font-mono text-xs">{s.sifra}</span>
                      <span className="min-w-0 flex-1 truncate">{baza.kosovnice.get(s.sifra)?.naziv}</span>
                      <span className="text-xs text-ink-500 tabular-nums">{Math.round(s.podobnost * 100)} %</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-500">Ni kosovnic z vsaj 60 % skupnih komponent.</p>
            )}
          </div>
          <div>
            <h3 className="mb-1 text-sm font-bold">Uporabljena v sestavih ({starsi.length})</h3>
            {starsi.length ? (
              <ul className="flex max-h-64 flex-col divide-y divide-ink-100 overflow-auto rounded-lg border border-ink-200 text-sm">
                {starsi.map((s) => (
                  <li key={s}>
                    <button type="button" title="Odpri nadrejeno kosovnico" onClick={() => odpri(s)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-ink-50">
                      <span className="font-mono text-xs">{s}</span>
                      <span className="min-w-0 flex-1 truncate">{baza.kosovnice.get(s)?.naziv}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-500">Ni uporabljena v drugih kosovnicah (končni izdelek).</p>
            )}
          </div>
        </div>
        <p className="text-xs text-ink-400">RISP šifra {k.risp}</p>
      </div>
  );
}

const preklopiV = (s: Set<string>, id: string) => {
  const n = new Set(s);
  if (n.has(id)) n.delete(id);
  else n.add(id);
  return n;
};

function GumbDokazi({ u, odprt, preklopi }: { u: Ugotovitev; odprt: boolean; preklopi: () => void }) {
  const nalogi = !!u.nalogi;
  if (u.par)
    return (
      <Button
        size="sm"
        variant="neutral"
        icon={odprt ? ChevronDown : ChevronRight}
        hint={odprt ? "Skrij sestave s tem parom" : "Pokaži sestave, kjer sta dela skupaj, in njune količine"}
        onClick={(e) => {
          e.stopPropagation();
          preklopi();
        }}
      >
        Kje sta skupaj? ({u.par.primeri.length})
      </Button>
    );
  return (
    <Button
      size="sm"
      variant="neutral"
      icon={odprt ? ChevronDown : ChevronRight}
      hint={
        nalogi
          ? odprt
            ? "Skrij naloge"
            : "Pokaži naloge s planirano in porabljeno količino"
          : odprt
            ? "Skrij sorodne kosovnice"
            : "Pokaži sorodne kosovnice in njihove količine"
      }
      onClick={(e) => {
        e.stopPropagation();
        preklopi();
      }}
    >
      {nalogi ? `Kateri nalogi? (${u.nalogi!.length})` : `Katere so sorodne? (${u.dokazi?.length ?? 0})`}
    </Button>
  );
}

type KljucPara = "sifra" | "naziv" | "qa" | "qb";

/** Sestavi, kjer sta dela para skupaj: količine obeh, odstopanja od razmerja so označena. */
function DokaziPara({ baza, u, odpri, primerjaj }: { baza: Baza; u: Ugotovitev; odpri: (s: string) => void; primerjaj: (naslov: string, sifre: string[]) => void }) {
  const p = u.par!;
  const q = (s: string) => (baza.kosovnice.get(u.kosovnica)?.komponente ?? []).filter((x) => x.sifra === s).reduce((n, x) => n + x.kolicina, 0);
  const qa = q(p.a);
  const qb = q(p.b);
  const sort = useRazvrscanje<PrimerPara, KljucPara>({ sifra: (x) => x.sifra, naziv: (x) => x.naziv, qa: (x) => x.qa, qb: (x) => x.qb });
  const prikaz = sort.razvrsti(p.primeri);
  const vRazmerju = (x: PrimerPara) => Math.abs(x.qb - x.qa * p.razmerje) < 1e-6;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          Par: <b>{p.nazivA}</b> <span className="font-mono text-xs">{p.a}</span> ↔ <b>{p.nazivB}</b> <span className="font-mono text-xs">{p.b}</span>, razmerje{" "}
          <b>{p.razmerje >= 1 ? `${formatNum(p.razmerje)} : 1` : `1 : ${formatNum(Math.round(1 / p.razmerje))}`}</b> · ta kosovnica: <b>{formatNum(qa)}</b> : <b>{qb ? formatNum(qb) : "nima"}</b>
          <span className="text-ink-500"> · rumeno so sestavi, kjer razmerje ni enako (redke izjeme).</span>
        </span>
        <Button
          variant="primary"
          icon={GitCompareArrows}
          className="ml-auto"
          hint="Primerjaj s sestavi istega klasifikata, kjer sta dela skupaj"
          onClick={() => {
            // Samo kosovnice istega klasifikata (osnova z osnovami, peč s pečmi)
            const klas = baza.kosovnice.get(u.kosovnica)?.klasifikat ?? null;
            const iste = p.primeri.filter((x) => primerljivKlasifikat(klas, baza.kosovnice.get(x.sifra)?.klasifikat ?? null));
            primerjaj(`${u.kosovnica} in sestavi s parom`, [u.kosovnica, ...iste.slice(0, NAJVEC_STOLPCEV - 1).map((x) => x.sifra)]);
          }}
          disabled={!p.primeri.some((x) => primerljivKlasifikat(baza.kosovnice.get(u.kosovnica)?.klasifikat ?? null, baza.kosovnice.get(x.sifra)?.klasifikat ?? null))}
        >
          Primerjaj v matriki
        </Button>
      </div>
      <TabelaDrsnik className="max-h-80 overflow-auto rounded-lg border border-ink-200 bg-white">
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="sifra">Sestav</SortTh>
              <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
              <SortTh sort={sort} kljuc="qa" desno hint={`Količina ${p.nazivA}`}>{p.a}</SortTh>
              <SortTh sort={sort} kljuc="qb" desno hint={`Količina ${p.nazivB}`}>{p.b}</SortTh>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-fines-50 font-semibold">
              <td className="font-mono text-xs">{u.kosovnica}</td>
              <td>{baza.kosovnice.get(u.kosovnica)?.naziv} (ta)</td>
              <td className="text-right tabular-nums">{formatNum(qa)}</td>
              <td className="text-right tabular-nums text-nok-600">{qb ? formatNum(qb) : "—"}</td>
            </tr>
            {prikaz.map((x) => (
              <tr key={x.sifra} className={`cursor-pointer ${vRazmerju(x) ? "" : "bg-warn-50"}`} onClick={() => odpri(x.sifra)} title="Odpri sestav">
                <td className="font-mono text-xs whitespace-nowrap">{x.sifra}</td>
                <td>{x.naziv}</td>
                <td className="text-right tabular-nums">{formatNum(x.qa)}</td>
                <td className={`text-right tabular-nums ${vRazmerju(x) ? "" : "font-bold text-warn-700"}`}>{formatNum(x.qb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TabelaDrsnik>
    </div>
  );
}

type KljucNaloga = "st" | "rok" | "kos" | "plan" | "por" | "raz";
type NalogPorabe = NonNullable<Ugotovitev["nalogi"]>[number];

/** Zaključeni nalogi, na katerih temelji ugotovitev porabe: planirano (iz kosovnice ob odprtju DN) proti dejansko izdanemu. */
function DokaziPorabe({ u }: { u: Ugotovitev }) {
  const sort = useRazvrscanje<NalogPorabe, KljucNaloga>({ st: (n) => n.st, rok: (n) => n.rok, kos: (n) => n.kosov, plan: (n) => n.planirano, por: (n) => n.porabljeno, raz: (n) => n.porabljeno - n.planirano });
  const prikaz = sort.razvrsti(u.nalogi ?? []);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-ink-600">
        Vir: <b>Izdaje v proizvodnjo</b> - planirano je količina iz kosovnice ob odprtju naloga, porabljeno je dejansko izdano (z doizdajami). Material {u.komponenta} je lahko v nalogu tudi iz globljih sestavov.
      </span>
      <TabelaDrsnik className="overflow-x-auto rounded-lg border border-ink-200 bg-white">
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="st">Nalog</SortTh>
              <SortTh sort={sort} kljuc="rok">Rok izdelave</SortTh>
              <SortTh sort={sort} kljuc="kos" desno hint="Razpisana količina izdelkov na nalogu">Kosov</SortTh>
              <SortTh sort={sort} kljuc="plan" desno hint="Količina materiala po kosovnici ob odprtju naloga">Planirano</SortTh>
              <SortTh sort={sort} kljuc="por" desno hint="Dejansko izdano na nalog">Porabljeno</SortTh>
              <SortTh sort={sort} kljuc="raz" desno hint="Porabljeno - planirano (pozitivno = doizdano)">Razlika</SortTh>
            </tr>
          </thead>
          <tbody>
            {prikaz.map((n) => {
              const r = n.porabljeno - n.planirano;
              return (
                <tr key={n.st}>
                  <td className="font-mono text-xs whitespace-nowrap">{n.st}</td>
                  <td className="whitespace-nowrap">{n.rok ? formatShort(n.rok.slice(0, 10)) : ""}</td>
                  <td className="text-right tabular-nums">{formatNum(n.kosov)}</td>
                  <td className="text-right tabular-nums">{formatNum(n.planirano)}</td>
                  <td className="text-right tabular-nums">{formatNum(n.porabljeno)}</td>
                  <td className={`text-right tabular-nums font-bold ${Math.abs(r) < 1e-4 ? "text-ink-300" : r > 0 ? "text-nok-600" : "text-warn-700"}`}>
                    {Math.abs(r) < 1e-4 ? "0" : `${r > 0 ? "+" : ""}${formatNum(Math.round(r * 1000) / 1000)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TabelaDrsnik>
    </div>
  );
}

/** Besede naziva sorodne kosovnice, ki jih naša nima (npr. "10HTB" proti "05HTB") - pogosto razložijo razliko. */
function razlikaNaziva(nas: string, njen: string): Set<string> {
  const b = new Set(nas.toLowerCase().split(/[\s,]+/));
  return new Set(njen.split(/[\s,]+/).filter((x) => x && !b.has(x.toLowerCase())));
}

type KljucDokaza = "sifra" | "naziv" | "pod" | "kol" | "drevo";

/** Sorodne kosovnice, na katerih temelji ugotovitev: kakšno količino komponente imajo (ali je nimajo). */
function DokaziSorodnih({ baza, u, odpri, primerjaj }: { baza: Baza; u: Ugotovitev; odpri: (s: string) => void; primerjaj: (naslov: string, sifre: string[]) => void }) {
  const kos = baza.kosovnice.get(u.kosovnica);
  const nasa = kos?.komponente.filter((p) => p.sifra === u.komponenta).reduce((n, p) => n + p.kolicina, 0) ?? 0;
  const imaNasa = !!kos?.komponente.some((p) => p.sifra === u.komponenta);
  const dokazi = u.dokazi ?? [];
  const pogostost = new Map<number, number>();
  for (const d of dokazi) if (d.kolicina !== null) pogostost.set(d.kolicina, (pogostost.get(d.kolicina) ?? 0) + 1);
  // Pravilo z oznako: primerjamo s sorodnimi z isto oznako v nazivu (npr. Refresh), ne z večino vseh
  const zOznako = u.koda === "SOR_OZNAKA" ? new Set(u.sorodne ?? []) : null;
  const oznakaBesedilo = zOznako ? (/»(.+)«/.exec(u.opis)?.[1] ?? "") : "";
  const moda = zOznako
    ? (dokazi.find((d) => zOznako.has(d.sifra))?.kolicina ?? null)
    : ([...pogostost].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
  // Skupaj v celem drevesu (s podsestavi): komponenta je lahko v sorodni na drugem nivoju (npr. ventilator v plošči 099-10110)
  const vDrevesu = useMemo(() => {
    const m = new Map<string, number | null>();
    if (!u.komponenta || baza.kosovnice.has(u.komponenta)) return m;
    for (const s of [u.kosovnica, ...(u.dokazi ?? []).map((d) => d.sifra)]) m.set(s, razvijDoKosov(baza, s).get(u.komponenta) ?? null);
    return m;
  }, [baza, u]);
  const imaDrevo = vDrevesu.size > 0;
  const sort = useRazvrscanje<Dokaz, KljucDokaza>({ sifra: (d) => d.sifra, naziv: (d) => d.naziv, pod: (d) => d.podobnost, kol: (d) => d.kolicina, drevo: (d) => vDrevesu.get(d.sifra) ?? null });
  const prikaz = sort.razvrsti(dokazi);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          Ta kosovnica: <b>{imaNasa ? formatNum(nasa) : "nima komponente"}</b>
          {moda !== null && (
            <>
              {" "}
              · {zOznako ? <>sorodne z oznako »{oznakaBesedilo}« (označene): </> : "večina sorodnih: "}
              <b>{formatNum(moda)}</b>
            </>
          )}
          <span className="text-ink-500"> · krepko so besede v nazivu, ki jih ta kosovnica nima - pogosto razložijo razliko (velikost, izvedba).</span>
        </span>
        <Button
          variant="primary"
          icon={GitCompareArrows}
          className="ml-auto"
          hint="Odpri matriko primerjave te kosovnice in njenih sorodnih"
          onClick={() => primerjaj(`${u.kosovnica} in ${dokazi.length} sorodnih`, [u.kosovnica, ...dokazi.map((d) => d.sifra)])}
        >
          Primerjaj v matriki
        </Button>
      </div>
      <TabelaDrsnik className="overflow-x-auto rounded-lg border border-ink-200 bg-white">
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="sifra">Sorodna kosovnica</SortTh>
              <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
              <SortTh sort={sort} kljuc="pod" desno hint="Delež skupnih komponent s to kosovnico">Podobnost</SortTh>
              <SortTh sort={sort} kljuc="kol" desno hint={`Količina komponente ${u.komponenta ?? ""} neposredno v kosovnici (na tem nivoju) - po tem primerja pravilo`}>
                Neposredno
              </SortTh>
              {imaDrevo && (
                <SortTh sort={sort} kljuc="drevo" desno hint={`Skupaj v celem drevesu, s podsestavi (npr. v plošči ali osnovi) - pravilo javi napako samo, če razlika obstaja tudi tu`}>
                  S podsestavi
                </SortTh>
              )}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-fines-50 font-semibold">
              <td className="font-mono text-xs">{u.kosovnica}</td>
              <td>{kos?.naziv} (ta)</td>
              <td />
              <td className="text-right tabular-nums">{imaNasa ? formatNum(nasa) : "—"}</td>
              {imaDrevo && <td className="text-right tabular-nums">{vDrevesu.get(u.kosovnica) == null ? "nima" : formatNum(vDrevesu.get(u.kosovnica)!)}</td>}
            </tr>
            {prikaz.map((d) => {
              const razlika = razlikaNaziva(kos?.naziv ?? "", d.naziv);
              return (
                <tr
                  key={d.sifra}
                  className={`cursor-pointer ${zOznako?.has(d.sifra) ? "bg-fines-50 font-semibold" : ""}`}
                  onClick={() => odpri(d.sifra)}
                  title={zOznako?.has(d.sifra) ? "Sorodna z isto oznako v nazivu - odpri" : "Odpri sorodno kosovnico"}
                >
                  <td className="font-mono text-xs whitespace-nowrap">{d.sifra}</td>
                  <td>
                    {d.naziv.split(/([\s,]+)/).map((w, i) => (
                      <span key={i} className={razlika.has(w) ? "font-bold text-sync-600" : ""}>
                        {w}
                      </span>
                    ))}
                  </td>
                  <td className="text-right tabular-nums text-ink-500">{d.podobnost !== null ? `${Math.round(d.podobnost * 100)} %` : ""}</td>
                  <td className={`text-right tabular-nums font-bold ${d.kolicina === null ? "text-ink-300" : d.kolicina === moda ? "text-ink-900" : "text-warn-700"}`}>
                    {d.kolicina === null ? (imaDrevo && vDrevesu.get(d.sifra) != null ? "—" : "nima") : formatNum(d.kolicina)}
                  </td>
                  {imaDrevo && (
                    <td
                      className={`text-right tabular-nums ${vDrevesu.get(d.sifra) == null ? "text-ink-300" : "text-ink-700"}`}
                      title={d.kolicina === null && vDrevesu.get(d.sifra) != null ? "Ni na tem nivoju, je pa v podsestavu" : undefined}
                    >
                      {vDrevesu.get(d.sifra) == null ? "nima" : formatNum(vDrevesu.get(d.sifra)!)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TabelaDrsnik>
    </div>
  );
}

function Podatek({ oznaka, vrednost, rdece }: { oznaka: string; vrednost: string; rdece?: boolean }) {
  return (
    <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2">
      <div className="text-xs text-ink-500">{oznaka}</div>
      <div className={`font-semibold ${rdece ? "text-nok-600" : ""}`}>{vrednost}</div>
    </div>
  );
}

/** Drevo kosovnice za pregled: sestavi se razpirajo, ugotovitve so oznake v vrstici. */
function DrevoPregled({ baza, koren, ugotovitve, odpri }: { baza: Baza; koren: string; ugotovitve: Ugotovitev[]; odpri: (s: string) => void }) {
  const [razprti, setRazprti] = useState<Set<string>>(new Set());
  const [iskanje, setIskanje] = useState("");
  const [izbran, setIzbran] = useState(0);
  const okvir = useRef<HTMLDivElement>(null);
  const poKomp = useMemo(() => {
    const m = new Map<string, Ugotovitev[]>();
    for (const u of ugotovitve) {
      const k = `${u.kosovnica}|${u.komponenta ?? ""}`;
      m.set(k, [...(m.get(k) ?? []), u]);
    }
    return m;
  }, [ugotovitve]);
  const vSestavu = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of ugotovitve) m.set(u.kosovnica, (m.get(u.kosovnica) ?? 0) + 1);
    return m;
  }, [ugotovitve]);
  const sortD = useRazvrscanje<{ sifra: string; naziv: string; kolicina: number; klasifikat: string | null }, "sifra" | "naziv" | "kol">({
    sifra: (r) => r.sifra,
    naziv: (r) => r.naziv,
    kol: (r) => r.kolicina,
  });

  // Iskanje po celem drevesu (tudi v zaprtih sestavih): zadetki rumeno, sestavi z zadetki se razprejo
  const najdeno = useMemo(() => {
    const zadetki: string[] = [];
    const predniki = new Set<string>();
    if (!iskanje.trim()) return { zadetki, predniki };
    const obisk = (stars: string, nivo: number, pot: string, starsi: string[]) => {
      const k = baza.kosovnice.get(stars);
      if (!k || nivo > 12) return;
      sortD.razvrsti(k.komponente).forEach((p, i) => {
        const kljuc = `${pot}/${p.sifra}#${i}`;
        if (ujemaIskanje(iskanje, [p.sifra, p.naziv, baza.identi.get(p.sifra)?.risp_sifra])) {
          zadetki.push(kljuc);
          for (const x of starsi) predniki.add(x);
        }
        if (baza.kosovnice.has(p.sifra)) obisk(p.sifra, nivo + 1, kljuc, [...starsi, kljuc]);
      });
    };
    obisk(koren, 0, koren, []);
    return { zadetki, predniki };
  }, [baza, koren, iskanje, sortD]);
  const aktiven = najdeno.zadetki.length ? Math.min(izbran, najdeno.zadetki.length - 1) : -1;
  const trenutni = aktiven >= 0 ? najdeno.zadetki[aktiven] : null;
  const zadetki = useMemo(() => new Set(najdeno.zadetki), [najdeno]);
  // Drsi samo znotraj drevesa do trenutnega zadetka
  useEffect(() => {
    const el = trenutni ? okvir.current?.querySelector<HTMLElement>(`[data-kljuc="${CSS.escape(trenutni)}"]`) : null;
    const sc = okvir.current?.firstElementChild as HTMLElement | null | undefined;
    if (!el || !sc) return;
    const r = el.getBoundingClientRect();
    const o = sc.getBoundingClientRect();
    sc.scrollTop += r.top - o.top - sc.clientHeight / 2 + r.height / 2;
  }, [trenutni]);
  const premakni = (d: number) => setIzbran((aktiven + d + najdeno.zadetki.length) % najdeno.zadetki.length);

  function vrstice(stars: string, nivo: number, pot: string): ReactNode {
    const k = baza.kosovnice.get(stars);
    if (!k || nivo > 12) return null;
    return sortD.razvrsti(k.komponente).map((p, i) => {
      const kljuc = `${pot}/${p.sifra}#${i}`;
      const ima = baza.kosovnice.has(p.sifra);
      const vsebujeZadetek = najdeno.predniki.has(kljuc);
      const odprt = razprti.has(kljuc) || vsebujeZadetek;
      const zadetek = zadetki.has(kljuc);
      const u = poKomp.get(`${stars}|${p.sifra}`) ?? [];
      const notri = ima ? (vSestavu.get(p.sifra) ?? 0) : 0;
      return (
        <Fragment key={kljuc}>
          <tr data-kljuc={kljuc} className={zadetek ? `!bg-[#f5ff00] text-ink-900 ${kljuc === trenutni ? "outline outline-2 -outline-offset-2 outline-ink-700" : ""}` : ""}>
            <td className="whitespace-nowrap" style={{ paddingLeft: `${nivo * 16 + 8}px` }}>
              {ima ? (
                <button
                  type="button"
                  disabled={vsebujeZadetek}
                  title={vsebujeZadetek ? "Vsebuje zadetek iskanja - počisti iskanje za zlaganje" : odprt ? "Zloži sestav" : "Razpri sestav"}
                  onClick={() => setRazprti((s) => { const n = new Set(s); if (n.has(kljuc)) n.delete(kljuc); else n.add(kljuc); return n; })}
                  className="mr-1 inline-flex align-middle text-ink-500 hover:text-fines-600"
                >
                  {odprt ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              ) : (
                <span className="mr-1 inline-block w-4" />
              )}
              <span className="font-mono text-xs">{p.sifra}</span>
            </td>
            <td className={ima ? "font-semibold" : ""}>
              {p.naziv}
              {ima && (
                <Button size="sm" variant="neutral" icon={ExternalLink} hint="Odpri ta sestav v tem oknu (Nazaj te vrne)" className="ml-2" onClick={() => odpri(p.sifra)}>
                  odpri
                </Button>
              )}
            </td>
            <td className="text-right tabular-nums">{formatNum(p.kolicina)}</td>
            <td>
              <span className="inline-flex flex-wrap gap-1">
                {u.map((x) => (
                  <span key={x.id} title={`${PRAVILA[x.koda].naslov}: ${x.opis}${x.pojasnilo ? ` ${x.pojasnilo}` : ""}`} className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${RESNOST[x.resnost].cls}`}>
                    {PRAVILA[x.koda].naslov}
                  </span>
                ))}
                {notri > 0 && (
                  <span title="Število ugotovitev znotraj tega sestava" className="rounded-full border border-ink-300 px-1.5 py-0.5 text-[11px] text-ink-600">
                    v sestavu: {notri}
                  </span>
                )}
              </span>
            </td>
          </tr>
          {odprt && vrstice(p.sifra, nivo + 1, kljuc)}
        </Fragment>
      );
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <FilterVrstica>
        <FilterIskanje
          label="Poišči komponento"
          value={iskanje}
          onChange={(v) => {
            setIskanje(v);
            setIzbran(0);
          }}
          placeholder="Šifra, naziv, RISP ..."
          hint="Razkrij in rumeno označi najdene komponente v celem drevesu"
          className="w-full sm:w-72"
        />
        {iskanje.trim() && (
          <div className="flex items-end gap-2">
            <span role="status" aria-live="polite" className="flex h-10 items-center text-sm tabular-nums text-ink-600">
              {najdeno.zadetki.length ? `${aktiven + 1} / ${najdeno.zadetki.length}` : "Ni zadetkov"}
            </span>
            <Button variant="neutral" icon={ChevronUp} hint="Pokaži prejšnjo najdeno komponento" disabled={!najdeno.zadetki.length} onClick={() => premakni(-1)} aria-label="Prejšnji zadetek" />
            <Button variant="neutral" icon={ChevronDown} hint="Pokaži naslednjo najdeno komponento" disabled={!najdeno.zadetki.length} onClick={() => premakni(1)} aria-label="Naslednji zadetek" />
            <Button variant="neutral" hint="Počisti iskanje in povrni zložene sestave" onClick={() => setIskanje("")}>
              Počisti
            </Button>
          </div>
        )}
      </FilterVrstica>
      <div ref={okvir}>
      <TabelaDrsnik className="max-h-[50vh] overflow-auto rounded-lg">
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sortD} kljuc="sifra">Šifra</SortTh>
              <SortTh sort={sortD} kljuc="naziv">Naziv</SortTh>
              <SortTh sort={sortD} kljuc="kol" desno>Količina</SortTh>
              <th className="px-2 py-2 text-left">Ugotovitve</th>
            </tr>
          </thead>
          <tbody>{vrstice(koren, 0, koren)}</tbody>
        </table>
      </TabelaDrsnik>
      </div>
    </div>
  );
}

// =====================================================================
// IZVOZ
// =====================================================================

function izvozi(baza: Baza, uporaba: Map<string, number>, ugotovitve: Ugotovitev[], poKosovnici: Map<string, Ugotovitev[]>, iskanje: string) {
  const status = (s: string) => baza.identi.get(s)?.status ?? "";
  return prenesiExcel(
    [
      {
        ime: "Ugotovitve",
        vrstice: [
          ["Resnost", "Skupina", "Pravilo", "Kosovnica", "Naziv kosovnice", "Status kosovnice", "V izdelkih", "Komponenta", "Naziv komponente", "Opis", "Pojasnilo", "Dokazi: sorodne kosovnice (količina) / nalogi (planirano → porabljeno)"],
          ...[...ugotovitve]
            .sort((a, b) => RESNOST[a.resnost].red - RESNOST[b.resnost].red || a.kosovnica.localeCompare(b.kosovnica))
            .map((u) => [
              RESNOST[u.resnost].naslov,
              SKUPINE[PRAVILA[u.koda].skupina].naslov,
              PRAVILA[u.koda].naslov,
              u.kosovnica,
              baza.kosovnice.get(u.kosovnica)?.naziv ?? "",
              status(u.kosovnica),
              uporaba.get(u.kosovnica) ?? 0,
              u.komponenta ?? "",
              u.komponentaNaziv ?? "",
              u.opis,
              u.pojasnilo ?? "",
              u.par
                ? `${u.par.a} ↔ ${u.par.b} (${u.par.vRazmerju} od ${u.par.skupaj} sestavov v razmerju ${formatNum(u.par.razmerje)})`
                : u.nalogi
                ? u.nalogi.map((n) => `${n.st} (${formatNum(n.planirano)} → ${formatNum(n.porabljeno)})`).join(", ")
                : u.dokazi
                  ? u.dokazi.map((d) => `${d.sifra} (${d.kolicina === null ? "nima" : formatNum(d.kolicina)})`).join(", ")
                  : (u.sorodne ?? []).join(", "),
            ]),
        ],
        sirine: [10, 14, 28, 16, 50, 12, 9, 16, 45, 50, 40, 30],
      },
      {
        ime: "Po kosovnicah",
        vrstice: [
          ["Kosovnica", "Naziv", "Klasifikat", "Status", "Komponent", "V izdelkih", "Napake", "Opozorila", "Namigi"],
          ...[...poKosovnici].map(([s, u]) => [
            s,
            baza.kosovnice.get(s)?.naziv ?? "",
            baza.kosovnice.get(s)?.klasifikat ?? "",
            status(s),
            baza.kosovnice.get(s)?.komponente.length ?? 0,
            uporaba.get(s) ?? 0,
            u.filter((x) => x.resnost === "napaka").length,
            u.filter((x) => x.resnost === "opozorilo").length,
            u.filter((x) => x.resnost === "namig").length,
          ]),
        ],
        sirine: [16, 55, 9, 12, 10, 10, 8, 9, 8],
      },
      {
        ime: "Pravila",
        vrstice: [["Pravilo", "Skupina", "Resnost", "Kaj preveri"], ...(Object.keys(PRAVILA) as KodaPravila[]).map((k) => [PRAVILA[k].naslov, SKUPINE[PRAVILA[k].skupina].naslov, RESNOST[PRAVILA[k].resnost].naslov, PRAVILA[k].opis])],
        sirine: [32, 20, 10, 100],
      },
    ],
    `Analiza kosovnic ${iskanje || "vse"} ${formatDatumUra(new Date().toISOString())}`,
  );
}
