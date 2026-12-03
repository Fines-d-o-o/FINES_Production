"use client";

// RAZVOJ → Generiranje kosovnic → "Pot do izdelka": iz razlike naziva (predloga -> nov izdelek) in kataloga opcij
// aplikacija predlaga, kaj spremeniti v kosovnici. Znanje je naučeno iz obstoječih kosovnic (glej razvojOpcije.ts).

import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Lightbulb, Plus, Search, Sparkles, Wand2 } from "lucide-react";
import { formatNum } from "@/lib/stevila";
import { jeAktiven, kodeModela, type Baza } from "@/lib/razvojKosovnice";
import { obidi, type Vozel } from "@/lib/razvojGenerator";
import {
  iskanjePoFunkciji,
  katalogOpcij,
  kodeOsnutka,
  naucenePare,
  normOznaka,
  oznakeNaziva,
  razlikaNazivov,
  receptOznake,
  umestiKorak,
  uporabiKorak,
  vrstaIzdelka,
  znacilnostiOznake,
  type Korak,
  type KorakRecepta,
  type Prilagoditev,
  type Recept,
  type ZadetekFunkcije,
  type Znacilnost,
} from "@/lib/razvojOpcije";
import { Button } from "@/components/ui/Button";
import { FilterIskanje } from "@/components/ui/Filtri";
import { SortTh, TabelaDrsnik, useRazvrscanje } from "@/components/ui/Tabela";
import { useToast } from "@/components/ui/Toast";
import { TABELA } from "./skupno";

type Props = {
  baza: Baza;
  koren: Vozel;
  predloga: string;
  spremeniKoren: (k: Vozel) => void;
  pokazi: (uid: string) => void;
};

const BARVA_TIPA: Record<Korak["tip"], { naslov: string; cls: string }> = {
  dodaj: { naslov: "Dodaj", cls: "bg-ok-50 text-ok-600" },
  odstrani: { naslov: "Odstrani", cls: "bg-nok-50 text-nok-600" },
  zamenjaj: { naslov: "Zamenjaj", cls: "bg-sync-50 text-sync-600" },
  kolicina: { naslov: "Količina", cls: "bg-warn-50 text-warn-700" },
};

/** Korak "dodaj" za poljuben ident (iz značilnosti ali iskanja po funkciji). */
const korakDodaj = (sifra: string, naziv: string): Korak => ({ kljuc: `dodaj|${sifra}`, tip: "dodaj", sifra, naziv, kolicina: 1, iz: null, izNaziv: null, izKolicina: null, podkoraki: [] });

/** Ali je ident že v osnutku (kjerkoli). */
function vOsnutku(koren: Vozel): Set<string> {
  const s = new Set<string>();
  obidi(koren, (v, starsi) => {
    if (!v.odstranjen && !starsi.some((x) => x.odstranjen) && v.sifra) s.add(v.sifra);
  });
  return s;
}

export function PotDoIzdelka({ baza, koren, predloga, spremeniKoren, pokazi }: Props) {
  const predlogaNaziv = baza.kosovnice.get(predloga)?.naziv ?? "";
  const razlika = useMemo(() => razlikaNazivov(predlogaNaziv, koren.naziv), [predlogaNaziv, koren.naziv]);
  const vrsta = useMemo(() => vrstaIzdelka(baza, predloga), [baza, predloga]);
  const pari = useMemo(() => naucenePare(baza), [baza]);
  const katalog = useMemo(() => katalogOpcij(baza, new Set(pari.keys())), [baza, pari]);
  const kode = useMemo(() => kodeOsnutka(baza, koren, predloga), [baza, koren, predloga]);
  const imaOsnutek = useMemo(() => vOsnutku(koren), [koren]);
  const oznakePredloge = useMemo(() => new Set(oznakeNaziva(predlogaNaziv)), [predlogaNaziv]);
  const oznakeNovega = useMemo(() => new Set(oznakeNaziva(koren.naziv)), [koren.naziv]);

  // Vprašalnik: opcije iz kataloga (OP-) in oznake, naučene na izdelkih iste vrste
  const vprasalnik = useMemo(() => {
    const m = new Map<string, { koda: string; naziv: string | null; parov: number }>();
    // Ista koda za več modelov (L za OC-A in OC-B): vzemi opis za model osnutka
    const zaModel = (naziv: string) => [...kodeModela(naziv)].some(([kr, d]) => [...d].some((x) => kode.get(kr)?.has(x)));
    for (const o of katalog) if (o.koda && (!m.has(o.koda) || zaModel(o.naziv))) m.set(o.koda, { koda: o.koda, naziv: o.naziv, parov: 0 });
    for (const [oznaka, l] of pari) {
      const n = l.filter((p) => p.vrsta === vrsta).length;
      if (!n) continue;
      const e = m.get(oznaka);
      if (e) e.parov = n;
      else if (n >= 2 && /^[A-Z0-9+][A-Z0-9+,./-]{0,7}$/.test(oznaka)) m.set(oznaka, { koda: oznaka, naziv: null, parov: n });
    }
    return [...m.values()].sort((a, b) => Number(!!b.naziv) - Number(!!a.naziv) || b.parov - a.parov || a.koda.localeCompare(b.koda));
  }, [katalog, pari, vrsta, kode]);

  const preklopiOznako = (koda: string) => {
    const besede = koren.naziv.split(/\s+/).filter(Boolean);
    const ima = besede.some((b) => normOznaka(b) === koda);
    const naziv = ima ? besede.filter((b) => normOznaka(b) !== koda).join(" ") : `${koren.naziv.trim()} ${koda}`;
    spremeniKoren({ ...koren, naziv });
  };

  const opisKode = (koda: string) => vprasalnik.find((o) => o.koda === koda)?.naziv ?? null;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Razlika naziva */}
      <div className="rounded-xl border border-fines-200 bg-gradient-to-r from-fines-50 to-white p-3">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold text-fines-700">
          <Sparkles className="h-4 w-4" /> Kaj je drugače od predloge
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {razlika.vse.map((t, i) => (
            <span
              key={`${t.oznaka}-${i}`}
              title={t.tip === "dodana" ? "Nov izdelek ima to oznako, predloga ne" : t.tip === "odvzeta" ? "Predloga ima to oznako, nov izdelek ne" : "Enako kot predloga"}
              className={`rounded-md px-2 py-1 font-mono text-sm ${
                t.tip === "dodana" ? "bg-ok-500 font-bold text-white" : t.tip === "odvzeta" ? "bg-nok-50 font-bold text-nok-600 line-through" : "bg-white text-ink-500 ring-1 ring-ink-200"
              }`}
            >
              {t.tip === "dodana" ? "+" : t.tip === "odvzeta" ? "−" : ""}
              {t.oznaka}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-600">
          {razlika.dodane.length + razlika.odvzete.length
            ? "Za vsako oznako spodaj aplikacija pokaže, kaj to pomeni v kosovnici - naučeno iz izdelkov, ki se razlikujejo samo po tej oznaki."
            : "Naziv je enak predlogi. Dodaj oznako v naziv zgoraj ali izberi opcijo spodaj (npr. WT) - aplikacija predlaga, kaj spremeniti."}
        </p>
      </div>

      {/* 2. Vprašalnik opcij */}
      <div>
        <h3 className="mb-1 flex items-center gap-2 text-sm font-bold">
          <Wand2 className="h-4 w-4 text-fines-600" /> Katere opcije ima nov izdelek?
        </h3>
        <p className="mb-2 text-xs text-ink-500">
          Opcije iz kataloga opcijske opreme (OP-…) in oznake, ki jih ima vsaj en par izdelkov vrste {vrsta}. Klik doda ali odstrani oznako v nazivu novega izdelka.
        </p>
        <div className="flex flex-wrap gap-2">
          {vprasalnik.map((o) => {
            const vNovem = oznakeNovega.has(o.koda);
            const vPredlogi = oznakePredloge.has(o.koda);
            return (
              <button
                key={o.koda}
                type="button"
                onClick={() => preklopiOznako(o.koda)}
                title={`${o.naziv ?? o.koda}${o.parov ? ` · naučeno iz ${o.parov} parov izdelkov ${vrsta}` : " · ni para izdelkov - predlogi iz značilnosti in iskanja"}${vPredlogi ? " · predloga to že ima" : ""} - klik ${vNovem ? "odstrani" : "doda"} oznako`}
                className={`flex max-w-64 flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                  vNovem ? "border-2 border-fines-500 bg-fines-50" : "border-ink-200 bg-white hover:bg-ink-100"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="font-mono text-sm font-bold">{o.koda}</span>
                  {vNovem && <CheckCircle2 className="h-3.5 w-3.5 text-fines-600" />}
                  {vPredlogi && <span className="rounded bg-ink-100 px-1 text-[10px] text-ink-600">v predlogi</span>}
                  {o.parov > 0 && <span className="ml-auto text-[10px] text-ink-500">{o.parov} parov</span>}
                </span>
                {o.naziv && <span className="truncate text-xs text-ink-600">{o.naziv}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Recepti za oznake */}
      {[...razlika.dodane.map((o) => ({ o, dodana: true })), ...razlika.odvzete.map((o) => ({ o, dodana: false }))].map(({ o, dodana }) => (
        <KarticaOznake
          key={`${o}-${dodana}`}
          baza={baza}
          koren={koren}
          predloga={predloga}
          vrsta={vrsta}
          oznaka={o}
          dodana={dodana}
          opis={opisKode(o)}
          kode={kode}
          imaOsnutek={imaOsnutek}
          spremeniKoren={spremeniKoren}
          pokazi={pokazi}
        />
      ))}

      {/* 4. Iskanje po funkciji */}
      <IskanjeFunkcije baza={baza} koren={koren} kode={kode} imaOsnutek={imaOsnutek} spremeniKoren={spremeniKoren} />
    </div>
  );
}

// =====================================================================
// KARTICA OZNAKE: recept (pari) + značilnosti
// =====================================================================

type Izbira = { izbran: boolean; prilagoditev: Prilagoditev; alternativa: string | null };

function KarticaOznake({
  baza,
  koren,
  predloga,
  vrsta,
  oznaka,
  dodana,
  opis,
  kode,
  imaOsnutek,
  spremeniKoren,
  pokazi,
}: {
  baza: Baza;
  koren: Vozel;
  predloga: string;
  vrsta: string;
  oznaka: string;
  dodana: boolean;
  opis: string | null;
  kode: Map<string, Set<string>>;
  imaOsnutek: Set<string>;
  spremeniKoren: (k: Vozel) => void;
  pokazi: (uid: string) => void;
}) {
  const notify = useToast();
  const recept = useMemo(() => receptOznake(baza, oznaka, predloga, dodana), [baza, oznaka, predloga, dodana]);
  const znacilnosti = useMemo(() => (dodana ? znacilnostiOznake(baza, oznaka, vrsta) : null), [baza, oznaka, vrsta, dodana]);
  const [izbire, setIzbire] = useState<Record<string, Partial<Izbira>>>({});
  const [pokaziPare, setPokaziPare] = useState(false);
  const [pokaziZnac, setPokaziZnac] = useState(!recept?.koraki.length);

  const koraki = useMemo(() => recept?.koraki ?? [], [recept]);
  const umestitve = useMemo(() => new Map(koraki.map((k) => [k.kljuc, umestiKorak(baza, koren, k, kode)])), [baza, koren, koraki, kode]);
  const izbira = (k: KorakRecepta): Izbira => {
    const u = umestitve.get(k.kljuc)!;
    const zanesljiv = recept!.pari.length >= 2 && k.podpora >= 2 && k.podpora / recept!.pari.length >= 0.5;
    const privzeta: Izbira = {
      // Samodejno samo točni zadetki - del iste vrste mora potrditi razvojnik
      izbran: u.stanje === "pripravljen" && zanesljiv && !u.poVrsti,
      prilagoditev: u.drugModel ? (u.alternative.length ? "alternativa" : "kot_je") : "kot_je",
      alternativa: u.alternative[0]?.sifra ?? null,
    };
    return { ...privzeta, ...izbire[k.kljuc] };
  };
  const nastavi = (kljuc: string, d: Partial<Izbira>) => setIzbire((x) => ({ ...x, [kljuc]: { ...x[kljuc], ...d } }));
  const izbrani = koraki.filter((k) => izbira(k).izbran && umestitve.get(k.kljuc)?.stanje === "pripravljen");

  function uporabi(seznam: { k: Korak; i: Izbira }[]) {
    let k = koren;
    let n = 0;
    for (const { k: korak, i } of seznam) {
      const nov = uporabiKorak(baza, k, k, korak, kode, i.prilagoditev, i.alternativa);
      if (nov !== k) n++;
      k = nov;
    }
    if (n) {
      spremeniKoren(k);
      notify("success", `Narejenih korakov: ${n}. Spremembe in nove idente vidiš v zavihkih Kosovnica in Spremembe.`);
    } else notify("error", "Ni bilo kaj narediti - osnutek to že ima.");
  }

  const sortK = useRazvrscanje<KorakRecepta, "tip" | "ident" | "kol" | "pod">({
    tip: (k) => k.tip,
    ident: (k) => k.naziv,
    kol: (k) => k.kolicina,
    pod: (k) => k.podpora,
  });

  return (
    <section className="overflow-hidden rounded-xl border border-ink-200 bg-white">
      <header className={`flex flex-wrap items-center gap-2 px-3 py-2 ${dodana ? "bg-ok-50" : "bg-nok-50"}`}>
        <span className={`rounded-md px-2 py-0.5 font-mono text-base font-bold ${dodana ? "bg-ok-500 text-white" : "bg-nok-500 text-white"}`}>
          {dodana ? "+" : "−"}
          {oznaka}
        </span>
        <span className="font-semibold">{opis ?? (dodana ? "Nova oznaka v nazivu" : "Oznaka predloge, ki je nov izdelek nima")}</span>
        {recept && (
          <span className="ml-auto text-xs text-ink-600" title="Pari izdelkov, ki se v nazivu razlikujejo samo po tej oznaki">
            naučeno iz <b>{recept.pari.length}</b> {recept.pari.length === 1 ? "para" : "parov"} · {recept.obseg}
          </span>
        )}
      </header>
      <div className="flex flex-col gap-3 p-3">
        {!recept && (
          <p className="flex items-start gap-2 text-sm text-ink-600">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn-500" />
            Ni para izdelkov, ki bi se razlikoval samo po »{oznaka}«. {dodana ? "Spodaj so značilnosti izdelkov s to oznako; če je opcija povsem nova, poišči sestave z iskanjem po funkciji." : "Preveri ročno, kaj v predlogi pripada tej oznaki."}
          </p>
        )}
        {recept && !koraki.length && (
          <p className="text-sm text-ink-600">Pari se med seboj ne ujemajo (vsak ima druge spremembe) - ni skupnega recepta. Poglej pare in značilnosti.</p>
        )}
        {recept && recept.pari.length === 1 && koraki.length > 0 && (
          <p className="flex items-center gap-2 text-xs font-semibold text-warn-700">
            <AlertTriangle className="h-4 w-4" /> Samo en par - koraki niso izbrani samodejno, preveri vsakega.
          </p>
        )}

        {koraki.length > 0 && (
          <TabelaDrsnik className="overflow-x-auto rounded-lg border border-ink-200">
            <table className={TABELA}>
              <thead className="fp-thead">
                <tr>
                  <th className="w-8 px-2 py-2" />
                  <SortTh sort={sortK} kljuc="tip">Korak</SortTh>
                  <SortTh sort={sortK} kljuc="ident">Ident</SortTh>
                  <SortTh sort={sortK} kljuc="kol" desno>Kol.</SortTh>
                  <SortTh sort={sortK} kljuc="pod" desno hint="V koliko parih je ta korak">Podpora</SortTh>
                  <th className="px-2 py-2 text-left">V osnutku</th>
                </tr>
              </thead>
              <tbody>
                {sortK.razvrsti(koraki).map((k) => {
                  const u = umestitve.get(k.kljuc)!;
                  const i = izbira(k);
                  const delez = k.podpora / recept!.pari.length;
                  return (
                    <tr key={k.kljuc} className="align-top">
                      <td>
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-fines-500"
                          checked={i.izbran}
                          disabled={u.stanje !== "pripravljen"}
                          onChange={(e) => nastavi(k.kljuc, { izbran: e.target.checked })}
                          title={u.stanje === "pripravljen" ? "Izberi korak za izvedbo" : u.opis}
                        />
                      </td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${BARVA_TIPA[k.tip].cls}`}>{BARVA_TIPA[k.tip].naslov}</span>
                      </td>
                      <td className="min-w-72">
                        {k.tip === "zamenjaj" && (
                          <span className="block text-xs text-ink-500 line-through">
                            <span className="font-mono">{k.iz}</span> {k.izNaziv}
                          </span>
                        )}
                        <span className="font-mono text-xs">{k.sifra}</span> <span className={k.tip === "odstrani" ? "line-through" : "font-semibold"}>{k.naziv}</span>
                        {k.podkoraki.length > 0 && <span className="block text-xs text-ink-500">sestav z {k.podkoraki.length} spremembami glede na prejšnjega</span>}
                      </td>
                      <td className="text-right tabular-nums">{k.tip === "kolicina" ? `${formatNum(k.izKolicina ?? 0)} → ${formatNum(k.kolicina)}` : k.tip === "odstrani" ? "" : formatNum(k.kolicina)}</td>
                      <td className="text-right">
                        <span className="inline-flex items-center gap-1.5" title={`Korak je v ${k.podpora} od ${recept!.pari.length} parov: ${k.pari.join(", ")}`}>
                          <span className="h-1.5 w-12 overflow-hidden rounded-full bg-ink-100">
                            <span className={`block h-full ${delez >= 0.75 ? "bg-ok-500" : "bg-warn-400"}`} style={{ width: `${Math.round(delez * 100)}%` }} />
                          </span>
                          <span className="text-xs tabular-nums">
                            {k.podpora}/{recept!.pari.length}
                          </span>
                        </span>
                      </td>
                      <td className="min-w-72">
                        <span className={`text-xs ${u.stanje === "pripravljen" ? "text-ink-700" : u.stanje === "ze" ? "text-ok-600" : "text-warn-700"}`}>
                          {u.stanje === "ze" && "✓ "}
                          {u.opis}
                        </span>
                        {u.uid && u.stanje === "pripravljen" && k.tip !== "dodaj" && (
                          <button type="button" className="ml-1 text-xs text-fines-600 hover:underline" title="Pokaži del v drevesu kosovnice" onClick={() => pokazi(u.uid!)}>
                            pokaži
                          </button>
                        )}
                        {u.drugModel && u.stanje === "pripravljen" && (
                          <div className="mt-1 flex flex-col gap-1 rounded-lg border border-warn-400 bg-warn-50 p-2">
                            <span className="flex items-center gap-1 text-xs font-semibold text-warn-700">
                              <AlertTriangle className="h-3.5 w-3.5" /> Naučeno na {u.drugModel}, nov izdelek je {[...kode].map(([kr, d]) => `${kr}-${[...d].join(",")}`).join(", ")}
                            </span>
                            <select
                              className="h-8 rounded-md border border-ink-200 bg-white px-2 text-xs"
                              title="Kako uporabiti del, ki je za drug model"
                              value={i.prilagoditev === "alternativa" ? `alt:${i.alternativa}` : i.prilagoditev}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v.startsWith("alt:")) nastavi(k.kljuc, { prilagoditev: "alternativa", alternativa: v.slice(4) });
                                else nastavi(k.kljuc, { prilagoditev: v as Prilagoditev });
                              }}
                            >
                              {u.alternative.map((a) => (
                                <option key={a.sifra} value={`alt:${a.sifra}`}>
                                  Uporabi {a.sifra} {a.naziv}
                                </option>
                              ))}
                              <option value="nov_ident">Nov ident za ta model (kopija {k.sifra})</option>
                              <option value="kot_je">Uporabi {k.sifra} kot je (če ustreza)</option>
                            </select>
                            {!u.alternative.length && <span className="text-[11px] text-ink-600">Za ta model ni dela iste vrste - verjetno je potreben nov ident (kopija), ki ga razvoj prilagodi.</span>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaDrsnik>
        )}
        {koraki.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Wand2} hint="Izvedi izbrane korake na osnutku" disabled={!izbrani.length} onClick={() => uporabi(izbrani.map((k) => ({ k, i: izbira(k) })))}>
              Uporabi izbrane korake ({izbrani.length})
            </Button>
            {recept && (
              <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-600 hover:text-fines-600" title="Pokaži pare izdelkov, iz katerih je recept" onClick={() => setPokaziPare((x) => !x)}>
                {pokaziPare ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                Pari izdelkov ({recept.pari.filter((p) => !p.skladen).length} odstopa)
              </button>
            )}
          </div>
        )}
        {recept && (pokaziPare || !koraki.length) && <SeznamParov baza={baza} recept={recept} />}

        {znacilnosti && (
          <div>
            <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-600 hover:text-fines-600" title="Kaj imajo izdelki s to oznako pogosto, drugi redko" onClick={() => setPokaziZnac((x) => !x)}>
              {pokaziZnac ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Značilnosti izdelkov z »{oznaka}« ({znacilnosti.z.length} izdelkov {vrsta} z oznako, {znacilnosti.brez} brez)
            </button>
            {pokaziZnac && (
              <TabelaZnacilnosti
                baza={baza}
                znacilnosti={znacilnosti.komponente}
                imaOsnutek={imaOsnutek}
                dodaj={(z) => uporabi([{ k: korakDodaj(z.sifra, z.naziv), i: { izbran: true, prilagoditev: "kot_je", alternativa: null } }])}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function SeznamParov({ baza, recept }: { baza: Baza; recept: Recept }) {
  const opisKoraka = (kljuc: string) => {
    const k = recept.koraki.find((x) => x.kljuc === kljuc);
    return k ? `${BARVA_TIPA[k.tip].naslov.toLowerCase()} ${k.naziv}` : kljuc;
  };
  const sort = useRazvrscanje<Recept["pari"][number], "brez" | "z" | "ok">({ brez: (p) => p.brez, z: (p) => p.z, ok: (p) => Number(p.skladen) });
  return (
    <TabelaDrsnik className="overflow-x-auto rounded-lg border border-ink-200">
      <table className={TABELA}>
        <thead className="fp-thead">
          <tr>
            <SortTh sort={sort} kljuc="brez">{recept.dodana ? "Brez oznake" : "Z oznako"}</SortTh>
            <SortTh sort={sort} kljuc="z">{recept.dodana ? `Z oznako ${recept.oznaka}` : "Brez oznake"}</SortTh>
            <SortTh sort={sort} kljuc="ok" hint="Ali par vsebuje vse korake recepta">Ujemanje</SortTh>
          </tr>
        </thead>
        <tbody>
          {sort.razvrsti(recept.pari).map((p) => {
            const [a, b] = recept.dodana ? [p.brez, p.z] : [p.z, p.brez];
            return (
              <tr key={`${p.brez}>${p.z}`} className="align-top">
                <td>
                  <span className="font-mono text-xs">{a}</span> {baza.kosovnice.get(a)?.naziv}
                </td>
                <td>
                  <span className="font-mono text-xs">{b}</span> {baza.kosovnice.get(b)?.naziv}
                </td>
                <td className="text-xs">
                  {p.skladen ? (
                    <span className="font-semibold text-ok-600">✓ ima vse korake</span>
                  ) : (
                    <span className="text-warn-700" title="Par nima vseh korakov recepta - morda je napaka v kosovnici ali posebnost izdelka">
                      ✗ nima: {p.manjka.map(opisKoraka).join(", ")}
                      <span className="block text-ink-500">preveri v Analizi - morda napaka v kosovnici {b}</span>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TabelaDrsnik>
  );
}

function TabelaZnacilnosti({ baza, znacilnosti, imaOsnutek, dodaj }: { baza: Baza; znacilnosti: Znacilnost[]; imaOsnutek: Set<string>; dodaj: (z: Znacilnost) => void }) {
  const sort = useRazvrscanje<Znacilnost, "sifra" | "naziv" | "z" | "brez">({ sifra: (z) => z.sifra, naziv: (z) => z.naziv, z: (z) => z.delezZ, brez: (z) => z.delezBrez });
  if (!znacilnosti.length) return <p className="mt-1 text-xs text-ink-500">Ni komponent, ki bi jih imeli izdelki z oznako izrazito pogosteje.</p>;
  return (
    <TabelaDrsnik className="mt-1 overflow-x-auto rounded-lg border border-ink-200">
      <table className={TABELA}>
        <thead className="fp-thead">
          <tr>
            <SortTh sort={sort} kljuc="sifra">Ident</SortTh>
            <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
            <SortTh sort={sort} kljuc="z" desno hint="Delež izdelkov z oznako, ki imajo ta ident">Z oznako</SortTh>
            <SortTh sort={sort} kljuc="brez" desno hint="Delež izdelkov iste vrste brez oznake, ki imajo ta ident">Brez</SortTh>
            <th className="px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {sort.razvrsti(znacilnosti).map((z) => (
            <tr key={z.sifra}>
              <td className="font-mono text-xs whitespace-nowrap">{z.sifra}</td>
              <td className={baza.kosovnice.has(z.sifra) ? "font-semibold" : ""} title={`Npr. v: ${z.primeri.join(", ")}`}>
                {z.naziv}
              </td>
              <td className="text-right tabular-nums font-bold text-ok-600">{Math.round(z.delezZ * 100)} %</td>
              <td className="text-right tabular-nums text-ink-500">{Math.round(z.delezBrez * 100)} %</td>
              <td className="text-right">
                {imaOsnutek.has(z.sifra) ? (
                  <span className="text-xs text-ok-600">✓ v osnutku</span>
                ) : (
                  <Button variant="neutral" icon={Plus} className="!h-8 !px-2 text-xs" hint="Dodaj ta ident v kosovnico novega izdelka" onClick={() => dodaj(z)}>
                    Dodaj
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TabelaDrsnik>
  );
}

// =====================================================================
// ISKANJE PO FUNKCIJI (nova stvar, ki je ni v nobenem izdelku te vrste)
// =====================================================================

function IskanjeFunkcije({
  baza,
  koren,
  kode,
  imaOsnutek,
  spremeniKoren,
}: {
  baza: Baza;
  koren: Vozel;
  kode: Map<string, Set<string>>;
  imaOsnutek: Set<string>;
  spremeniKoren: (k: Vozel) => void;
}) {
  const notify = useToast();
  const [iskanje, setIskanje] = useState("");
  const zadetki = useMemo(() => iskanjePoFunkciji(baza, iskanje), [baza, iskanje]);
  const [odprt, setOdprt] = useState<string | null>(null);
  const sort = useRazvrscanje<ZadetekFunkcije, "sifra" | "naziv" | "status" | "upo">({ sifra: (z) => z.sifra, naziv: (z) => z.naziv, status: (z) => z.status, upo: (z) => z.uporaba });
  return (
    <section className="rounded-xl border border-ink-200 bg-white p-3">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-bold">
        <Search className="h-4 w-4 text-fines-600" /> Iskanje po funkciji
      </h3>
      <p className="mb-2 text-xs text-ink-500">
        Nekaj povsem novega? Opiši, kaj mora izdelek imeti (npr. »rezervoar vode«, »LED«, »UTP«) - aplikacija poišče sestave in dele s tem v nazivu, tudi iz drugih vrst izdelkov, in pove, kje so uporabljeni.
      </p>
      <FilterIskanje label="Kaj potrebuje nov izdelek" value={iskanje} onChange={setIskanje} placeholder="npr. črpalka vode, rezervoar" hint="Vpiši funkcijo ali del - vse besede morajo biti v nazivu" className="w-full sm:w-96" />
      {iskanje.trim().length >= 2 && (
        <TabelaDrsnik className="mt-2 max-h-96 overflow-auto rounded-lg border border-ink-200">
          <table className={TABELA}>
            <thead className="fp-thead">
              <tr>
                <SortTh sort={sort} kljuc="sifra">Ident</SortTh>
                <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
                <SortTh sort={sort} kljuc="status">Status</SortTh>
                <SortTh sort={sort} kljuc="upo" desno hint="V koliko kosovnicah je neposredno uporabljen">Uporabljen v</SortTh>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {sort.razvrsti(zadetki).map((z) => (
                <Fragment key={z.sifra}>
                  <tr>
                    <td className="font-mono text-xs whitespace-nowrap">{z.sifra}</td>
                    <td className={z.sestav ? "font-semibold" : ""}>
                      {z.naziv}
                      {z.sestav && <span className="ml-1 rounded bg-ink-100 px-1 text-[10px] text-ink-600">sestav</span>}
                    </td>
                    <td className={`text-xs ${jeAktiven(z.status) ? "text-ink-600" : "font-semibold text-nok-600"}`}>{z.status ?? "—"}</td>
                    <td className="text-right">
                      {z.uporaba > 0 ? (
                        <button type="button" className="text-xs font-semibold tabular-nums text-fines-600 hover:underline" title="Pokaži, kje je uporabljen" onClick={() => setOdprt(odprt === z.sifra ? null : z.sifra)}>
                          {z.uporaba} kosovnic
                        </button>
                      ) : (
                        <span className="text-xs text-ink-300">ni uporabljen</span>
                      )}
                    </td>
                    <td className="text-right">
                      {imaOsnutek.has(z.sifra) ? (
                        <span className="text-xs text-ok-600">✓ v osnutku</span>
                      ) : (
                        <Button
                          variant="neutral"
                          icon={Plus}
                          className="!h-8 !px-2 text-xs"
                          hint="Dodaj v kosovnico novega izdelka (količina 1, uredi jo v drevesu)"
                          onClick={() => {
                            const k = uporabiKorak(baza, koren, koren, korakDodaj(z.sifra, z.naziv), kode);
                            if (k !== koren) {
                              spremeniKoren(k);
                              notify("success", `${z.sifra} je dodan v kosovnico.`);
                            }
                          }}
                        >
                          Dodaj
                        </Button>
                      )}
                    </td>
                  </tr>
                  {odprt === z.sifra && (
                    <tr className="bg-ink-50/60">
                      <td colSpan={5} className="text-xs text-ink-600">
                        Uporabljen v: {z.izdelki.map((s) => `${s} ${baza.kosovnice.get(s)?.naziv ?? ""}`).join(" · ")}
                        {z.uporaba > z.izdelki.length && ` … in še ${z.uporaba - z.izdelki.length}`}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!zadetki.length && (
                <tr>
                  <td colSpan={5} className="p-3 text-center text-ink-500">
                    Ni identov s tem v nazivu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TabelaDrsnik>
      )}
    </section>
  );
}
