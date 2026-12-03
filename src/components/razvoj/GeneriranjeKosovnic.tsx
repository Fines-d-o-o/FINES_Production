"use client";

import { naloziPravila, type PraviloRazvoja } from "@/lib/razvojPravila";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  Copy,
  FilePlus2,
  FileUp,
  FolderOpen,
  ListTree,
  Plus,
  Replace,
  Save,
  ScanSearch,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { supabaseConfigured } from "@/lib/supabase";
import { ujemaIskanje } from "@/lib/iskanje";
import { formatNum, formatVnos, parseNum } from "@/lib/stevila";
import { formatDatumUra } from "@/lib/dates";
import { jeAktiven, type Baza } from "@/lib/razvojKosovnice";
import { PRAVILA, RESNOST, type Ugotovitev } from "@/lib/razvojAnaliza";
import {
  SPOROCILO_048,
  izbrisi,
  izracunajSpremembe,
  izracunajStanja,
  izvoziExcel,
  kontrolaOsnutka,
  najdiZamenjave,
  naloziOsnutke,
  novOsnutek,
  novUid,
  noviIdenti,
  obidi,
  odpriOsnutek,
  odstraniOsnutek,
  oznakeNovih,
  podobnePredloge,
  podpisiBaze,
  posodobi,
  posodobiVse,
  predlogiZamenjave,
  preberiLokalno,
  shraniLokalno,
  shraniOsnutek,
  uvoziExcel,
  vozelIzBaze,
  type NovIdent,
  type Osnutek,
  type OsnutekVrstica,
  type Sprememba,
  type StanjeVozla,
  type Vozel,
  type ZadetekZamenjave,
} from "@/lib/razvojGenerator";
import { PodatkiVir } from "@/components/PodatkiVir";
import { Button, IconButton } from "@/components/ui/Button";
import { FilterCheckbox, FilterIskanje, FilterPolje, FilterVrstica } from "@/components/ui/Filtri";
import { IzbiraIskanje, type Moznost } from "@/components/ui/IzbiraIskanje";
import { Izvoz } from "@/components/ui/Izvoz";
import { Modal } from "@/components/ui/Modal";
import { ConfigMissing, ErrorText, SuccessText, WarningText } from "@/components/ui/Notice";
import { Podrazdelek } from "@/components/ui/Podrazdelek";
import { SortTh, TabelaDrsnik, TabelaOkvir, useRazvrscanje } from "@/components/ui/Tabela";
import { useToast } from "@/components/ui/Toast";
import { Zavihki } from "@/components/ui/Zavihki";
import { useBaza, type BazaRazvoja } from "./useBaza";
import { TABELA, ZnackaResnosti } from "./skupno";
import { PotDoIzdelka } from "./PotDoIzdelka";
import { razlikaNazivov } from "@/lib/razvojOpcije";

const VNOS = "h-10 w-full rounded-lg border border-ink-200 bg-white px-3 text-sm focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100";

// =====================================================================
// STRAN
// =====================================================================

export function GeneriranjeKosovnic() {
  const { podatki, napredek, napaka } = useBaza();
  const [osnutek, setOsnutek] = useState<Osnutek | null>(null);
  const [prebrano, setPrebrano] = useState(false);

  // Osnutek v delu se ob vrnitvi na stran odpre sam (shranjen v brskalniku)
  useEffect(() => {
    const o = preberiLokalno();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- branje localStorage šele v brskalniku
    if (o) setOsnutek(o);
    setPrebrano(true);
  }, []);
  useEffect(() => {
    if (prebrano) shraniLokalno(osnutek);
  }, [osnutek, prebrano]);

  if (!supabaseConfigured) return <ConfigMissing />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[min(100%,18rem)] flex-1">
          <h2 className="text-xl font-bold">Generiranje kosovnic</h2>
          <p className="text-sm text-ink-500">
            Nova kosovnica iz podobnega izdelka: kopiraj, zamenjaj, kar je drugače, aplikacija sama pove, kateri skupni sestavi potrebujejo nov ident. Na koncu Excel v obliki izvoza iz ERP in seznam sprememb za vnos.
          </p>
        </div>
        <PodatkiVir kljuci={["kosovnice", "identi"]} />
      </div>
      {napaka && <ErrorText>{napaka}</ErrorText>}
      {!podatki && !napaka && (
        <div className="fp-card flex items-center gap-3 p-4 text-sm text-ink-600">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-sync-500 border-t-transparent" aria-hidden />
          {napredek}
        </div>
      )}
      {podatki && !osnutek && <Zacetek podatki={podatki} odpri={setOsnutek} />}
      {podatki && osnutek && <Urejevalnik podatki={podatki} osnutek={osnutek} setOsnutek={setOsnutek} zapri={() => setOsnutek(null)} />}
    </div>
  );
}

// =====================================================================
// ZAČETEK: nov izdelek, predloga, shranjeni osnutki
// =====================================================================

function Zacetek({ podatki, odpri }: { podatki: BazaRazvoja; odpri: (o: Osnutek) => void }) {
  const { baza, sorodne } = podatki;
  const notify = useToast();
  const [naziv, setNaziv] = useState("");
  const [sifra, setSifra] = useState("");
  const [predloga, setPredloga] = useState("");
  const predlogi = useMemo(() => podobnePredloge(baza, naziv), [baza, naziv]);
  const moznosti = useMemo<Moznost[]>(
    () =>
      [...baza.kosovnice.values()].map((k) => ({
        kljuc: k.sifra,
        naslov: `${k.sifra} · ${k.naziv}`,
        podnaslov: `${baza.identi.get(k.sifra)?.status ?? ""} · ${k.komponente.length} komponent`,
        iskanje: [k.sifra, k.naziv, k.risp],
      })),
    [baza],
  );
  const izbrana = predloga ? baza.kosovnice.get(predloga) : undefined;

  return (
    <>
      <section className="fp-card flex min-w-0 flex-col gap-5 p-3 sm:p-4">
        <Podrazdelek st={1} naslov="Nov izdelek" poudarjen={!naziv.trim()}>
          <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
            <FilterPolje label="Naziv novega izdelka">
              <input className={VNOS} value={naziv} onChange={(e) => setNaziv(e.target.value)} placeholder="npr. Peč konvekcijska FB5-S CL 208V" title="Vpiši naziv novega izdelka" />
            </FilterPolje>
            <FilterPolje label="Nova šifra (če je že znana)">
              <input className={`${VNOS} font-mono`} value={sifra} onChange={(e) => setSifra(e.target.value)} placeholder="npr. 100-601.3020" title="Proizvodna šifra novega izdelka - neobvezno" />
            </FilterPolje>
          </div>
        </Podrazdelek>
        <Podrazdelek st={2} naslov="Predloga - podoben izdelek, ki ga kopiraš" poudarjen={!!naziv.trim() && !predloga}>
          {predlogi.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-600">Predlogi po nazivu - klik izbere</span>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {predlogi.map((p) => {
                  const izbran = p.sifra === predloga;
                  return (
                    <button
                      key={p.sifra}
                      type="button"
                      title="Izberi ta izdelek za predlogo"
                      onClick={() => setPredloga(p.sifra)}
                      className={`flex flex-col rounded-lg border px-3 py-2 text-left text-sm transition-colors ${izbran ? "border-2 border-fines-500 bg-fines-50" : "border-ink-200 bg-white hover:bg-ink-100"}`}
                    >
                      <span className="font-mono text-xs text-ink-500">{p.sifra}</span>
                      <span className="font-semibold">{p.naziv}</span>
                      <span className="text-xs text-ink-500">
                        {Math.round(p.podobnost * 100)} % ujemanje naziva · {p.komponent} komponent · {baza.identi.get(p.sifra)?.status ?? "—"}
                      </span>
                      <RazlikaPredloge predloga={p.naziv} nov={naziv} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <IzbiraIskanje
            label="Ali izberi poljubno kosovnico"
            hint="Izberi izdelek, katerega kosovnico kopiraš"
            placeholder="Izberi izdelek ali sestav ..."
            value={predloga}
            prikaz={izbrana ? `${izbrana.sifra} · ${izbrana.naziv}` : ""}
            moznosti={moznosti}
            onChange={setPredloga}
            className="w-full lg:max-w-2xl"
          />
          {izbrana && (
            <p className="text-xs text-ink-500">
              {izbrana.komponente.length} neposrednih komponent · sorodnih kosovnic: {sorodne.get(izbrana.sifra)?.length ?? 0}
              {!jeAktiven(baza.identi.get(izbrana.sifra)?.status) && <span className="ml-2 font-semibold text-warn-700">Predloga ni aktivna - preveri, ali je to res prava.</span>}
            </p>
          )}
        </Podrazdelek>
        <div className="flex justify-end">
          <Button
            variant="primary"
            icon={Copy}
            hint="Kopiraj kosovnico predloge v nov osnutek"
            disabled={!naziv.trim() || !predloga}
            onClick={() => {
              try {
                odpri(novOsnutek(baza, predloga, naziv, sifra));
              } catch (e) {
                notify("error", e instanceof Error ? e.message : String(e));
              }
            }}
          >
            Kopiraj kosovnico
          </Button>
        </div>
      </section>
      <ShranjeniOsnutki odpri={odpri} />
    </>
  );
}

/** Oznake, po katerih se nov izdelek razlikuje od predloge (+WT, −E1) - za te aplikacija predlaga korake. */
function RazlikaPredloge({ predloga, nov }: { predloga: string; nov: string }) {
  const r = razlikaNazivov(predloga, nov);
  if (!r.dodane.length && !r.odvzete.length) return <span className="mt-1 text-xs font-semibold text-ok-600">enak naziv</span>;
  return (
    <span className="mt-1 flex flex-wrap gap-1" title="Razlika v nazivu - v zavihku Pot do izdelka aplikacija predlaga, kaj to pomeni v kosovnici">
      {r.dodane.map((t) => (
        <span key={`+${t}`} className="rounded bg-ok-500 px-1.5 font-mono text-[11px] font-bold text-white">+{t}</span>
      ))}
      {r.odvzete.map((t) => (
        <span key={`-${t}`} className="rounded bg-nok-50 px-1.5 font-mono text-[11px] font-bold text-nok-600 line-through">−{t}</span>
      ))}
    </span>
  );
}

function ShranjeniOsnutki({ odpri }: { odpri: (o: Osnutek) => void }) {
  const notify = useToast();
  const [vrstice, setVrstice] = useState<OsnutekVrstica[] | null>(null);
  const [manjka, setManjka] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [osvezi, setOsvezi] = useState(0);
  useEffect(() => {
    naloziOsnutke()
      .then((r) => {
        setVrstice(r.vrstice);
        setManjka(r.manjka);
      })
      .catch((e) => setNapaka(e instanceof Error ? e.message : String(e)));
  }, [osvezi]);
  const sort = useRazvrscanje<OsnutekVrstica, "naziv" | "sifra" | "predloga" | "avtor" | "cas">({
    naziv: (r) => r.naziv,
    sifra: (r) => r.nova_sifra,
    predloga: (r) => r.predloga,
    avtor: (r) => r.uredil ?? r.avtor,
    cas: (r) => r.updated_at,
  });
  return (
    <section className="fp-card flex min-w-0 flex-col gap-3 p-3 sm:p-4">
      <h3 className="text-base font-bold">Shranjeni osnutki</h3>
      {manjka && <WarningText>{SPOROCILO_048}</WarningText>}
      {napaka && <ErrorText>{napaka}</ErrorText>}
      {vrstice && !manjka && (
        <TabelaOkvir>
          <table className={TABELA}>
            <thead className="fp-thead">
              <tr>
                <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
                <SortTh sort={sort} kljuc="sifra">Nova šifra</SortTh>
                <SortTh sort={sort} kljuc="predloga">Predloga</SortTh>
                <SortTh sort={sort} kljuc="avtor">Uredil</SortTh>
                <SortTh sort={sort} kljuc="cas">Spremenjeno</SortTh>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {sort.razvrsti(vrstice).map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold">{r.naziv}</td>
                  <td className="font-mono text-xs">{r.nova_sifra}</td>
                  <td className="font-mono text-xs">{r.predloga}</td>
                  <td className="text-xs text-ink-600">{r.uredil ?? r.avtor}</td>
                  <td className="whitespace-nowrap text-xs">{formatDatumUra(r.updated_at)}</td>
                  <td className="whitespace-nowrap text-right">
                    <span className="inline-flex gap-1">
                      <Button
                        variant="neutral"
                        icon={FolderOpen}
                        hint="Odpri osnutek za urejanje"
                        onClick={() =>
                          odpriOsnutek(r.id)
                            .then(odpri)
                            .catch((e) => notify("error", e instanceof Error ? e.message : String(e)))
                        }
                      >
                        Odpri
                      </Button>
                      <IconButton
                        variant="danger"
                        icon={Trash2}
                        hint="Odstrani osnutek s seznama"
                        onClick={() => {
                          if (!window.confirm(`Odstranim osnutek »${r.naziv}«?`)) return;
                          odstraniOsnutek(r.id)
                            .then(() => setOsvezi((x) => x + 1))
                            .catch((e) => notify("error", e instanceof Error ? e.message : String(e)));
                        }}
                      />
                    </span>
                  </td>
                </tr>
              ))}
              {!vrstice.length && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-ink-500">
                    Ni shranjenih osnutkov.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TabelaOkvir>
      )}
    </section>
  );
}

// =====================================================================
// UREJEVALNIK OSNUTKA
// =====================================================================

type Zavihek = "pot" | "kosovnica" | "spremembe" | "novi" | "kontrola";
const IME_ZAVIHKA: Record<Zavihek, string> = { pot: "Pot do izdelka", kosovnica: "Kosovnica", spremembe: "Spremembe", novi: "Novi identi", kontrola: "Kontrola" };
type Okno = { tip: "zamenjaj"; v: Vozel } | { tip: "dodaj"; v: Vozel } | { tip: "najdi" } | null;

function Urejevalnik({ podatki, osnutek, setOsnutek, zapri }: { podatki: BazaRazvoja; osnutek: Osnutek; setOsnutek: (o: Osnutek) => void; zapri: () => void }) {
  const { baza, sorodne, uporaba } = podatki;
  const notify = useToast();
  const [zavihek, setZavihekStanje] = useState<Zavihek>("pot");
  /** Zavihek, iz katerega je »pokaži v drevesu« skočil na Kosovnico - za gumb Nazaj. */
  const [vrnitev, setVrnitev] = useState<Zavihek | null>(null);
  const [obiskani, setObiskani] = useState<Set<Zavihek>>(() => new Set<Zavihek>(["pot"]));
  const setZavihek = (z: Zavihek) => {
    setZavihekStanje(z);
    setVrnitev(null);
    setObiskani((o) => (o.has(z) ? o : new Set([...o, z])));
  };
  const [okno, setOkno] = useState<Okno>(null);
  const [razprti, setRazprti] = useState<Set<string>>(() => new Set([osnutek.koren.uid]));
  const [poudarjen, setPoudarjen] = useState<string | null>(null);
  const [shranjujem, setShranjujem] = useState(false);
  const [neshranjeno, setNeshranjeno] = useState(osnutek.id === null);
  const datoteka = useRef<HTMLInputElement>(null);

  const koren = osnutek.koren;
  // Pravila razvoja (»Popravi povsod« v Analizi) - brez migracije 050 ali ob napaki se kontrola izvede brez njih
  const [pravilaRazvoja, setPravilaRazvoja] = useState<PraviloRazvoja[]>([]);
  useEffect(() => {
    naloziPravila().then(setPravilaRazvoja, () => setPravilaRazvoja([]));
  }, []);
  const podpisi = useMemo(() => podpisiBaze(baza), [baza]);
  const stanja = useMemo(() => izracunajStanja(baza, koren, podpisi), [baza, koren, podpisi]);
  const oznake = useMemo(() => oznakeNovih(koren, stanja), [koren, stanja]);
  const spremembe = useMemo(() => izracunajSpremembe(baza, koren, stanja, oznake), [baza, koren, stanja, oznake]);
  const novi = useMemo(() => noviIdenti(baza, koren, stanja, oznake), [baza, koren, stanja, oznake]);
  const kontrola = useMemo(
    () => kontrolaOsnutka(baza, koren, stanja, oznake, [osnutek.predloga, ...(sorodne.get(osnutek.predloga) ?? []).map((s) => s.sifra)], pravilaRazvoja),
    [baza, koren, stanja, oznake, osnutek.predloga, sorodne, pravilaRazvoja],
  );
  const postavk = useMemo(() => {
    let n = 0;
    obidi(koren, (v, starsi) => {
      if (!v.odstranjen && !starsi.some((s) => s.odstranjen)) n++;
    });
    return n - 1;
  }, [koren]);

  const spremeniKoren = (k: Vozel) => {
    setOsnutek({ ...osnutek, koren: k, naziv: k.naziv, posodobljen: new Date().toISOString() });
    setNeshranjeno(true);
  };
  const uredi = (uid: string, fn: (v: Vozel) => Vozel) => spremeniKoren(posodobi(koren, uid, fn));

  /** Skok na vozel v drevesu (iz sprememb, kontrole, novih identov). */
  function pokazi(uid: string) {
    const pot: string[] = [];
    obidi(koren, (v, starsi) => {
      if (v.uid === uid) pot.push(...starsi.map((s) => s.uid));
    });
    setRazprti((r) => new Set([...r, ...pot]));
    setPoudarjen(uid);
    const od = zavihek;
    setZavihek("kosovnica");
    if (od !== "kosovnica") setVrnitev(od);
  }
  useEffect(() => {
    if (!poudarjen || zavihek !== "kosovnica") return;
    const t = setTimeout(() => document.getElementById(`vozel-${poudarjen}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    return () => clearTimeout(t);
  }, [poudarjen, zavihek]);

  async function shrani() {
    setShranjujem(true);
    try {
      const o = await shraniOsnutek(osnutek);
      setOsnutek(o);
      setNeshranjeno(false);
      notify("success", "Osnutek je shranjen.");
    } catch (e) {
      notify("error", e instanceof Error ? e.message : String(e));
    } finally {
      setShranjujem(false);
    }
  }

  async function uvozi(file: File) {
    try {
      const o = await uvoziExcel(baza, file, osnutek, oznake);
      setOsnutek({ ...o, id: osnutek.id });
      setNeshranjeno(true);
      setRazprti(new Set([o.koren.uid]));
      notify("success", `Kosovnica iz datoteke ${file.name} je uvožena in primerjana s predlogo.`);
    } catch (e) {
      notify("error", e instanceof Error ? e.message : String(e));
    }
  }

  const napake = kontrola.filter((u) => u.resnost === "napaka").length;
  const opozorila = kontrola.filter((u) => u.resnost === "opozorilo").length;
  const predloga = baza.kosovnice.get(osnutek.predloga);

  return (
    <>
      <section className="fp-card flex min-w-0 flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <FilterPolje label="Naziv novega izdelka" className="min-w-[min(100%,20rem)] flex-1">
            <input className={VNOS} value={koren.naziv} onChange={(e) => uredi(koren.uid, (v) => ({ ...v, naziv: e.target.value }))} title="Naziv novega izdelka" />
          </FilterPolje>
          <FilterPolje label="Nova šifra" className="w-48">
            <input
              className={`${VNOS} font-mono`}
              value={osnutek.novaSifra}
              placeholder="še ni znana"
              title="Proizvodna šifra novega izdelka - neobvezno"
              onChange={(e) => {
                const s = e.target.value;
                setOsnutek({ ...osnutek, novaSifra: s, koren: { ...koren, sifra: s.trim() || null } });
                setNeshranjeno(true);
              }}
            />
          </FilterPolje>
          <div className="flex flex-wrap items-end gap-2">
            <Button variant="success" icon={Save} hint="Shrani osnutek v bazo za kasneje" onClick={shrani} disabled={shranjujem}>
              {shranjujem ? "Shranjujem ..." : "Shrani osnutek"}
            </Button>
            <Button
              variant="neutral"
              icon={X}
              hint="Zapri osnutek in začni novega"
              onClick={() => {
                if (neshranjeno && !window.confirm("Osnutek ni shranjen v bazo - zaprem vseeno? Spremembe se izgubijo.")) return;
                zapri();
              }}
            >
              Zapri
            </Button>
          </div>
          <Izvoz
            spomin="razvoj-generiranje"
            formati={[
              {
                koda: "xlsx",
                label: "Excel - kosovnica za ERP",
                hint: "Prenesi kosovnico, spremembe in nove idente",
                akcija: () => izvoziExcel(baza, osnutek, stanja, oznake, spremembe, novi, kontrola),
              },
            ]}
          />
          <FilterPolje label="Urejeno v Excelu">
            <Button variant="primary" icon={FileUp} hint="Naloži kosovnico, urejeno v Excelu" onClick={() => datoteka.current?.click()}>
              Uvozi Excel
            </Button>
            <input
              ref={datoteka}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void uvozi(f);
              }}
            />
          </FilterPolje>
        </div>
        <p className="text-xs text-ink-500">
          Kopija: <span className="font-mono">{osnutek.predloga}</span> · {predloga?.naziv ?? "predloge ni več v izvozu"}
          {osnutek.uvozId !== baza.uvozId && <span className="ml-2 font-semibold text-warn-700">Osnutek je narejen na starejšem uvozu kosovnic - preveri spremembe.</span>}
          {neshranjeno ? <span className="ml-2 text-warn-700">· ni shranjeno v bazo (hrani se v tem brskalniku)</span> : <span className="ml-2 text-ok-600">· shranjeno</span>}
        </p>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stevec naslov="Postavk v kosovnici" vrednost={postavk} opis={`predloga: ${predloga?.komponente.length ?? "?"} neposrednih`} onClick={() => setZavihek("kosovnica")} hint="Pokaži kosovnico" />
          <Stevec naslov="Spremembe za ERP" vrednost={spremembe.length} opis="po kopiranju predloge v ERP" onClick={() => setZavihek("spremembe")} hint="Pokaži spremembe za vnos v ERP" barva="text-sync-600" />
          <Stevec naslov="Novi identi" vrednost={novi.length} opis="odpreti v ERP" onClick={() => setZavihek("novi")} hint="Pokaži identi, ki jih je treba odpreti" barva="text-fines-600" />
          <Stevec
            naslov="Kontrola"
            vrednost={napake + opozorila}
            opis={`${napake} napak · ${opozorila} opozoril`}
            onClick={() => setZavihek("kontrola")}
            hint="Pokaži ugotovitve kontrole osnutka"
            barva={napake ? "text-nok-600" : opozorila ? "text-warn-700" : "text-ok-600"}
          />
        </div>
      </section>

      <div>
        <Zavihki
          label="Pogled osnutka"
          value={zavihek}
          onChange={setZavihek}
          zavihki={[
            { koda: "pot", label: "Pot do izdelka", hint: "Kaj spremeniti glede na predlogo - opcije, naučene iz obstoječih kosovnic", icon: Wand2 },
            { koda: "kosovnica", label: "Kosovnica", hint: "Uredi kosovnico novega izdelka", icon: ListTree },
            { koda: "spremembe", label: `Spremembe (${spremembe.length})`, hint: "Kaj spremeniti v ERP po kopiranju predloge", icon: ClipboardList },
            { koda: "novi", label: `Novi identi (${novi.length})`, hint: "Identi, ki jih je treba odpreti v ERP", icon: FilePlus2 },
            { koda: "kontrola", label: `Kontrola (${kontrola.length})`, hint: "Pravila iz Analize na novi kosovnici", icon: ScanSearch },
          ]}
        />
        <section className="fp-card flex min-w-0 flex-col gap-3 rounded-tl-none p-3 sm:p-4">
          {/* Zavihki ostanejo naloženi (skriti): vprašalnik, razprte vrstice in razvrstitev se ob vrnitvi ohranijo */}
          <div hidden={zavihek !== "pot"}>
            <PotDoIzdelka baza={baza} koren={koren} predloga={osnutek.predloga} spremeniKoren={spremeniKoren} pokazi={pokazi} />
          </div>
          {obiskani.has("kosovnica") && (
            <div hidden={zavihek !== "kosovnica"} className="flex flex-col gap-3">
              {vrnitev && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-fines-500 bg-fines-50 px-3 py-2 text-sm">
                  <span>
                    Prišel si iz zavihka <b>{IME_ZAVIHKA[vrnitev]}</b> - postavka je v drevesu poudarjena.
                  </span>
                  <Button size="sm" variant="neutral" icon={ArrowLeft} hint={`Nazaj na zavihek ${IME_ZAVIHKA[vrnitev]}`} className="ml-auto" onClick={() => setZavihek(vrnitev)}>
                    Nazaj na {IME_ZAVIHKA[vrnitev]}
                  </Button>
                </div>
              )}
              <Drevo
                baza={baza}
                uporaba={uporaba}
                koren={koren}
                stanja={stanja}
                oznake={oznake}
                razprti={razprti}
                setRazprti={setRazprti}
                poudarjen={poudarjen}
                uredi={uredi}
                spremeniKoren={spremeniKoren}
                odpriOkno={setOkno}
              />
            </div>
          )}
          {obiskani.has("spremembe") && (
            <div hidden={zavihek !== "spremembe"}>
              <TabelaSprememb spremembe={spremembe} pokazi={pokazi} />
            </div>
          )}
          {obiskani.has("novi") && (
            <div hidden={zavihek !== "novi"}>
              <TabelaNovih
                novi={novi}
                baza={baza}
                pokazi={pokazi}
                preimenuj={(uid, naziv) => uredi(uid, (v) => ({ ...v, naziv }))}
                uporabiObstojeci={(uid, sifra) => uredi(uid, (v) => ({ ...vozelIzBaze(baza, sifra, v.kolicina, { sifra: v.izvorSifra, kolicina: v.izvorKolicina }), uid: v.uid }))}
              />
            </div>
          )}
          {obiskani.has("kontrola") && (
            <div hidden={zavihek !== "kontrola"}>
              <TabelaKontrole kontrola={kontrola} pokazi={pokazi} />
            </div>
          )}
        </section>
      </div>

      {okno?.tip === "zamenjaj" && (
        <OknoZamenjaj
          baza={baza}
          v={okno.v}
          koren={koren}
          onClose={() => setOkno(null)}
          potrdi={(k) => {
            spremeniKoren(k);
            setOkno(null);
          }}
        />
      )}
      {okno?.tip === "dodaj" && (
        <OknoDodaj
          baza={baza}
          stars={okno.v}
          onClose={() => setOkno(null)}
          dodaj={(nov) => {
            uredi(okno.v.uid, (v) => ({ ...v, otroci: [...v.otroci, nov] }));
            setRazprti((r) => new Set([...r, okno.v.uid]));
            setPoudarjen(nov.uid);
            setOkno(null);
          }}
        />
      )}
      {okno?.tip === "najdi" && (
        <OknoNajdi
          baza={baza}
          koren={koren}
          onClose={() => setOkno(null)}
          potrdi={(k, n) => {
            spremeniKoren(k);
            setOkno(null);
            notify("success", `Zamenjanih identov: ${n}.`);
          }}
        />
      )}
    </>
  );
}

function Stevec({ naslov, vrednost, opis, onClick, hint, barva = "text-ink-900" }: { naslov: string; vrednost: number; opis: string; onClick: () => void; hint: string; barva?: string }) {
  return (
    <button type="button" title={hint} onClick={onClick} className="flex flex-col rounded-lg border border-ink-200 bg-white px-3 py-2 text-left transition-colors hover:bg-ink-100">
      <span className="text-xs font-semibold text-ink-600">{naslov}</span>
      <span className={`text-2xl font-bold tabular-nums ${barva}`}>{formatNum(vrednost)}</span>
      <span className="text-xs text-ink-500">{opis}</span>
    </button>
  );
}

// =====================================================================
// DREVO (urejanje)
// =====================================================================

type KljucD = "sifra" | "naziv" | "kol";

function Drevo({
  baza,
  uporaba,
  koren,
  stanja,
  oznake,
  razprti,
  setRazprti,
  poudarjen,
  uredi,
  spremeniKoren,
  odpriOkno,
}: {
  baza: Baza;
  uporaba: Map<string, number>;
  koren: Vozel;
  stanja: Map<string, StanjeVozla>;
  oznake: Map<string, string>;
  razprti: Set<string>;
  setRazprti: (fn: (s: Set<string>) => Set<string>) => void;
  poudarjen: string | null;
  uredi: (uid: string, fn: (v: Vozel) => Vozel) => void;
  spremeniKoren: (k: Vozel) => void;
  odpriOkno: (o: Okno) => void;
}) {
  const [iskanje, setIskanje] = useState("");
  const [samoSpremembe, setSamoSpremembe] = useState(false);
  const sort = useRazvrscanje<Vozel, KljucD>({ sifra: (v) => v.sifra ?? oznake.get(v.uid), naziv: (v) => v.naziv, kol: (v) => v.kolicina });

  const jeSprememba = (v: Vozel) => {
    const st = stanja.get(v.uid);
    return !!v.odstranjen || !v.izvorSifra || v.sifra !== v.izvorSifra || (v.izvorKolicina !== null && Math.abs(v.kolicina - v.izvorKolicina) > 1e-9) || !!st?.spremenjen || !!st?.nov;
  };
  // Vozli, ki jih filtri pokažejo (zadetek + vsi predniki)
  const vidni = useMemo(() => {
    if (!iskanje.trim() && !samoSpremembe) return null;
    const s = new Set<string>();
    obidi(koren, (v, starsi) => {
      if (v === koren) return;
      const ok = (!iskanje.trim() || ujemaIskanje(iskanje, [v.sifra, v.naziv, v.risp, oznake.get(v.uid)])) && (!samoSpremembe || jeSprememba(v));
      if (ok) {
        s.add(v.uid);
        for (const p of starsi) s.add(p.uid);
      }
    });
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [koren, iskanje, samoSpremembe, stanja, oznake]);

  const preklopi = (uid: string) =>
    setRazprti((r) => {
      const n = new Set(r);
      if (n.has(uid)) n.delete(uid);
      else n.add(uid);
      return n;
    });
  const razpriVse = () => {
    const s = new Set<string>();
    obidi(koren, (v) => {
      if (v.otroci.length) s.add(v.uid);
    });
    setRazprti(() => s);
  };

  function vrstica(v: Vozel, nivo: number, odstranjenStars: boolean): ReactNode {
    if (vidni && v !== koren && !vidni.has(v.uid)) return null;
    const st = stanja.get(v.uid);
    const jeKoren = v === koren;
    const odprt = razprti.has(v.uid) || (!!vidni && v.otroci.length > 0);
    const odstranjen = !!v.odstranjen || odstranjenStars;
    const nov = !!st?.nov && !odstranjen;
    const zamenjano = !!v.izvorSifra && v.sifra !== v.izvorSifra;
    const kolicinaSpremenjena = v.izvorKolicina !== null && Math.abs(v.kolicina - v.izvorKolicina) > 1e-9;
    const sestav = v.otroci.length > 0 || baza.kosovnice.has(v.sifra ?? "");
    const otroci = sort.razvrsti(v.otroci);
    return (
      <Fragment key={v.uid}>
        <tr
          id={`vozel-${v.uid}`}
          className={`${odstranjen ? "text-ink-400 line-through" : ""} ${poudarjen === v.uid ? "!bg-fines-50 outline outline-2 -outline-offset-2 outline-fines-500" : ""} ${jeKoren ? "bg-ink-100 font-bold" : ""}`}
        >
          <td className="whitespace-nowrap" style={{ paddingLeft: `${nivo * 18 + 8}px` }}>
            {v.otroci.length ? (
              <button type="button" title={odprt ? "Zloži sestav" : "Razpri sestav"} onClick={() => preklopi(v.uid)} className="mr-1 inline-flex align-middle text-ink-500 hover:text-fines-600">
                {odprt ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            ) : (
              <span className="mr-1 inline-block w-4" />
            )}
            <span className={`font-mono text-xs ${nov ? "font-bold text-fines-600" : ""}`}>{nov ? (oznake.get(v.uid) ?? "NOV") : v.sifra}</span>
            {nov && (v.sifra ?? v.kopijaOd) && !jeKoren && <span className="ml-1 font-mono text-[11px] text-ink-400">(iz {v.sifra ?? v.kopijaOd})</span>}
          </td>
          <td className="min-w-72">
            {nov && !jeKoren ? (
              <input
                className="h-8 w-full rounded border border-fines-300 bg-white px-2 text-sm focus:border-fines-500 focus:outline-none"
                value={v.naziv}
                title="Naziv novega identa - preimenuj, da se loči od izvora"
                onChange={(e) => uredi(v.uid, (x) => ({ ...x, naziv: e.target.value }))}
              />
            ) : (
              <span className={sestav ? "font-semibold" : ""}>{v.naziv}</span>
            )}
          </td>
          <td className="font-mono text-xs">{v.klasifikat}</td>
          <td className="text-xs">{v.vrsta}</td>
          <td className="text-right">
            {jeKoren ? (
              ""
            ) : (
              <input
                className={`h-8 w-20 rounded border px-2 text-right text-sm tabular-nums focus:border-fines-500 focus:outline-none ${kolicinaSpremenjena ? "border-warn-500 bg-warn-50" : "border-ink-200"}`}
                defaultValue={formatVnos(v.kolicina)}
                key={`${v.uid}-${v.kolicina}`}
                disabled={odstranjen}
                title={kolicinaSpremenjena ? `Količina v predlogi: ${formatNum(v.izvorKolicina)}` : "Količina na en kos sestava"}
                onBlur={(e) => {
                  const n = parseNum(e.target.value);
                  if (n !== null && n >= 0 && n !== v.kolicina) uredi(v.uid, (x) => ({ ...x, kolicina: n }));
                  else e.target.value = formatVnos(v.kolicina);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
              />
            )}
          </td>
          <td className="no-underline">
            <span className="inline-flex flex-wrap items-center gap-1 [text-decoration:none]">
              {jeKoren && <Znacka cls="bg-fines-500 text-white" hint="Nov izdelek - nova kosovnica">Nov izdelek</Znacka>}
              {v.odstranjen && <Znacka cls="bg-nok-500 text-white" hint="Odstranjeno iz kosovnice">Odstranjeno</Znacka>}
              {!jeKoren && !v.izvorSifra && !odstranjen && <Znacka cls="bg-ok-500 text-white" hint="Dodano glede na predlogo">Dodano</Znacka>}
              {zamenjano && !odstranjen && (
                <Znacka cls="bg-sync-500 text-white" hint={`Prej: ${v.izvorSifra} · ${baza.identi.get(v.izvorSifra!)?.naziv ?? ""}`}>
                  Zamenjano
                </Znacka>
              )}
              {kolicinaSpremenjena && !odstranjen && (
                <Znacka cls="bg-warn-400 text-ink-900" hint="Količina drugačna kot v predlogi">
                  {formatNum(v.izvorKolicina)} → {formatNum(v.kolicina)}
                </Znacka>
              )}
              {!jeKoren && st?.spremenjen && !odstranjen && v.sifra && (
                <select
                  value={v.odlocitev ?? "nov"}
                  title="Sestav je spremenjen - nov ident ali sprememba obstoječega"
                  onChange={(e) => uredi(v.uid, (x) => ({ ...x, odlocitev: e.target.value as "nov" | "obstojeci" }))}
                  className={`h-7 rounded border px-1 text-xs font-semibold ${v.odlocitev === "obstojeci" ? "border-warn-500 bg-warn-50 text-warn-700" : "border-fines-500 bg-fines-50 text-fines-700"}`}
                >
                  <option value="nov">Spremenjen sestav → nov ident</option>
                  <option value="obstojeci">Spremeni obstoječega ({uporaba.get(v.sifra) ?? 0} izdelkov)</option>
                </select>
              )}
              {!jeKoren && v.sifra === null && !odstranjen && <Znacka cls="bg-fines-500 text-white" hint="Ident še ne obstaja - odpri ga v ERP">Nov ident</Znacka>}
              {st?.enakObstojeci && !odstranjen && (
                <button
                  type="button"
                  title={`Sestav z enakimi komponentami že obstaja: ${st.enakObstojeci} · ${baza.kosovnice.get(st.enakObstojeci)?.naziv ?? ""} - klik ga uporabi`}
                  onClick={() => uredi(v.uid, (x) => ({ ...vozelIzBaze(baza, st.enakObstojeci!, x.kolicina, { sifra: x.izvorSifra, kolicina: x.izvorKolicina }), uid: x.uid }))}
                  className="rounded-full border border-ok-500 bg-ok-50 px-2 py-0.5 text-[11px] font-bold text-ok-600 hover:bg-ok-500 hover:text-white"
                >
                  Obstaja: {st.enakObstojeci}
                </button>
              )}
            </span>
          </td>
          <td className="text-right text-xs tabular-nums text-ink-500" title="V koliko končnih izdelkih je ident uporabljen">
            {v.sifra && !jeKoren ? uporaba.get(v.sifra) || "" : ""}
          </td>
          <td className="whitespace-nowrap text-right">
            <span className="inline-flex gap-1">
              {!jeKoren && !odstranjenStars && !v.odstranjen && <IconButton icon={Replace} hint="Zamenjaj z drugim identom" onClick={() => odpriOkno({ tip: "zamenjaj", v })} className="!h-8 !w-8" />}
              {!odstranjen && <IconButton icon={Plus} hint="Dodaj komponento v ta sestav" onClick={() => odpriOkno({ tip: "dodaj", v })} className="!h-8 !w-8" />}
              {!jeKoren && !odstranjenStars && (v.odstranjen ? (
                <IconButton icon={Undo2} hint="Vrni postavko v kosovnico" onClick={() => uredi(v.uid, (x) => ({ ...x, odstranjen: false }))} className="!h-8 !w-8" />
              ) : v.izvorSifra ? (
                <IconButton icon={Trash2} hint="Odstrani postavko iz kosovnice" onClick={() => uredi(v.uid, (x) => ({ ...x, odstranjen: true }))} className="!h-8 !w-8 hover:!text-nok-600" />
              ) : (
                <IconButton icon={Trash2} hint="Izbriši dodano postavko" onClick={() => spremeniKoren(izbrisi(koren, v.uid))} className="!h-8 !w-8 hover:!text-nok-600" />
              ))}
            </span>
          </td>
        </tr>
        {odprt && otroci.map((o) => vrstica(o, nivo + 1, odstranjen))}
      </Fragment>
    );
  }

  return (
    <>
      <FilterVrstica>
        <FilterIskanje value={iskanje} onChange={setIskanje} placeholder="Šifra ali naziv v kosovnici" hint="Poišči komponento v kosovnici" />
        <FilterCheckbox label="Samo spremembe" checked={samoSpremembe} onChange={setSamoSpremembe} hint="Pokaži samo spremenjene postavke" />
        <div className="flex items-end gap-2">
          <Button variant="neutral" icon={ChevronsUpDown} hint="Razpri vse sestave" onClick={razpriVse}>
            Razpri vse
          </Button>
          <Button variant="neutral" icon={ChevronsDownUp} hint="Zloži vse sestave" onClick={() => setRazprti(() => new Set([koren.uid]))}>
            Zloži
          </Button>
        </div>
        <div className="ml-auto flex items-end">
          <Button variant="primary" icon={Replace} hint="Zamenjaj besedilo v nazivih (npr. 400V → 230V)" onClick={() => odpriOkno({ tip: "najdi" })}>
            Najdi in zamenjaj
          </Button>
        </div>
      </FilterVrstica>
      <p className="text-xs text-ink-500">
        Klik na <Replace className="inline h-3.5 w-3.5" /> zamenja ident, <Plus className="inline h-3.5 w-3.5" /> doda komponento, <Trash2 className="inline h-3.5 w-3.5" /> odstrani. Ko spremeniš
        komponento v skupnem sestavu, aplikacija sestav sama označi za nov ident (oranžna oznaka NOV-n) - obstoječi sestav v drugih izdelkih ostane nespremenjen.
      </p>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="sifra" hint="Razvrsti komponente znotraj sestavov po šifri">Šifra</SortTh>
              <SortTh sort={sort} kljuc="naziv" hint="Razvrsti komponente znotraj sestavov po nazivu">Naziv</SortTh>
              <th className="px-2 py-2 text-left">Klas.</th>
              <th className="px-2 py-2 text-left">Vrsta</th>
              <SortTh sort={sort} kljuc="kol" desno hint="Razvrsti komponente znotraj sestavov po količini">Količina</SortTh>
              <th className="px-2 py-2 text-left">Stanje</th>
              <th className="px-2 py-2 text-right" title="V koliko končnih izdelkih je ident">V izd.</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>{vrstica(koren, 0, false)}</tbody>
        </table>
      </TabelaOkvir>
    </>
  );
}

function Znacka({ cls, hint, children }: { cls: string; hint: string; children: ReactNode }) {
  return (
    <span title={hint} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>
      {children}
    </span>
  );
}

// =====================================================================
// OKNA: zamenjaj, dodaj, najdi in zamenjaj
// =====================================================================

function useMoznostiIdentov(baza: Baza) {
  return useMemo<Moznost[]>(
    () =>
      [...baza.identi.values()].map((i) => ({
        kljuc: i.sifra,
        naslov: `${i.sifra} · ${i.naziv ?? ""}`,
        podnaslov: `${i.status ?? "brez statusa"}${baza.kosovnice.has(i.sifra) ? ` · sestav (${baza.kosovnice.get(i.sifra)!.komponente.length} komp.)` : ""}`,
        iskanje: [i.sifra, i.naziv, i.risp_sifra],
      })),
    [baza],
  );
}

function OknoZamenjaj({ baza, v, koren, onClose, potrdi }: { baza: Baza; v: Vozel; koren: Vozel; onClose: () => void; potrdi: (k: Vozel) => void }) {
  const moznosti = useMoznostiIdentov(baza);
  const predlogi = useMemo(() => predlogiZamenjave(baza, v.sifra, v.naziv, v.klasifikat), [baza, v]);
  const [izbran, setIzbran] = useState("");
  const [nov, setNov] = useState(false);
  const [naziv, setNaziv] = useState(v.naziv);
  const [kolicina, setKolicina] = useState(formatVnos(v.kolicina));
  const pojavitev = useMemo(() => {
    let n = 0;
    obidi(koren, (x) => {
      if (x.sifra && x.sifra === v.sifra && !x.odstranjen) n++;
    });
    return n;
  }, [koren, v.sifra]);
  const [vse, setVse] = useState(false);
  const kol = parseNum(kolicina);
  const ok = (nov ? !!naziv.trim() : !!izbran) && kol !== null && kol >= 0;

  function uporabi() {
    if (!ok) return;
    const zamenjava = (x: Vozel): Vozel =>
      nov
        ? { ...x, sifra: null, risp: null, naziv: naziv.trim(), kolicina: x.uid === v.uid ? kol! : x.kolicina, kopijaOd: x.sifra ?? x.kopijaOd ?? null }
        : { ...vozelIzBaze(baza, izbran, x.uid === v.uid ? kol! : x.kolicina, { sifra: x.izvorSifra, kolicina: x.izvorKolicina }), uid: x.uid };
    potrdi(vse && v.sifra ? posodobiVse(koren, (x) => x !== koren && x.sifra === v.sifra && !x.odstranjen, zamenjava) : posodobi(koren, v.uid, zamenjava));
  }

  const izbranIdent = izbran ? baza.identi.get(izbran) : undefined;
  return (
    <Modal
      open
      title={`Zamenjaj ${v.sifra ?? "nov ident"}`}
      onClose={onClose}
      sirina="max-w-3xl"
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri brez zamenjave" onClick={onClose}>
            Prekliči
          </Button>
          <Button variant="success" icon={Replace} hint="Zamenjaj ident v kosovnici" disabled={!ok} onClick={uporabi}>
            Zamenjaj
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm">
          Zdaj: <span className="font-mono">{v.sifra ?? "NOV"}</span> · {v.naziv}
        </p>
        {predlogi.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-600">Predlogi - isti tip dela (klik izbere)</span>
            <TabelaDrsnik className="max-h-64 overflow-auto rounded-lg">
              <table className={TABELA}>
                <tbody>
                  {predlogi.map((p) => (
                    <tr
                      key={p.sifra}
                      className={`cursor-pointer ${izbran === p.sifra && !nov ? "!bg-fines-50 font-semibold" : ""}`}
                      title="Izberi ta ident za zamenjavo"
                      onClick={() => {
                        setIzbran(p.sifra);
                        setNov(false);
                      }}
                    >
                      <td className="font-mono text-xs whitespace-nowrap">{p.sifra}</td>
                      <td>{p.naziv}</td>
                      <td className={`text-xs whitespace-nowrap ${jeAktiven(p.status) ? "text-ink-500" : "font-semibold text-nok-600"}`}>{p.status ?? "—"}</td>
                      <td className="text-right text-xs whitespace-nowrap text-ink-500">{p.uporaba ? `v ${p.uporaba} sestavih` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TabelaDrsnik>
          </div>
        )}
        <IzbiraIskanje
          label="Ali poišči poljuben ident"
          hint="Poišči ident po šifri ali nazivu"
          placeholder="Šifra ali naziv ..."
          value={nov ? "" : izbran}
          prikaz={izbranIdent ? `${izbranIdent.sifra} · ${izbranIdent.naziv ?? ""}` : ""}
          moznosti={moznosti}
          onChange={(k) => {
            setIzbran(k);
            setNov(false);
          }}
        />
        {izbranIdent && !nov && !jeAktiven(izbranIdent.status) && <WarningText>Izbran ident ima status {izbranIdent.status ?? "brez statusa"}.</WarningText>}
        <FilterCheckbox label="Nov ident (še ni v ERP)" checked={nov} onChange={setNov} hint="Zamenjaj z identom, ki ga je treba odpreti" />
        {nov && (
          <FilterPolje label="Naziv novega identa">
            <input className={VNOS} value={naziv} onChange={(e) => setNaziv(e.target.value)} title="Naziv novega identa" />
          </FilterPolje>
        )}
        {nov && v.otroci.length > 0 && <p className="text-xs text-ink-500">Komponente sestava ostanejo - uredi jih v drevesu.</p>}
        <div className="flex flex-wrap items-end gap-3">
          <FilterPolje label="Količina">
            <input className={`${VNOS} w-28 text-right`} value={kolicina} onChange={(e) => setKolicina(e.target.value)} inputMode="decimal" title="Količina na en kos sestava" />
          </FilterPolje>
          {pojavitev > 1 && <FilterCheckbox label={`Zamenjaj vse pojavitve v kosovnici (${pojavitev})`} checked={vse} onChange={setVse} hint="Zamenjaj ident povsod v tej kosovnici" />}
        </div>
      </div>
    </Modal>
  );
}

function OknoDodaj({ baza, stars, onClose, dodaj }: { baza: Baza; stars: Vozel; onClose: () => void; dodaj: (v: Vozel) => void }) {
  const moznosti = useMoznostiIdentov(baza);
  const [izbran, setIzbran] = useState("");
  const [nov, setNov] = useState(false);
  const [naziv, setNaziv] = useState("");
  const [klasifikat, setKlasifikat] = useState("096");
  const [kolicina, setKolicina] = useState("1");
  const kol = parseNum(kolicina);
  const ok = (nov ? !!naziv.trim() : !!izbran) && kol !== null && kol > 0;
  const izbranIdent = izbran ? baza.identi.get(izbran) : undefined;
  return (
    <Modal
      open
      title={`Dodaj komponento v ${stars.sifra ?? stars.naziv}`}
      onClose={onClose}
      sirina="max-w-2xl"
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri brez dodajanja" onClick={onClose}>
            Prekliči
          </Button>
          <Button
            variant="success"
            icon={Plus}
            hint="Dodaj komponento v sestav"
            disabled={!ok}
            onClick={() =>
              dodaj(
                nov
                  ? { uid: novUid(), sifra: null, risp: null, naziv: naziv.trim(), klasifikat, vrsta: ["096", "097", "099"].includes(klasifikat) ? "P" : "M", kolicina: kol!, otroci: [], izvorSifra: null, izvorKolicina: null }
                  : vozelIzBaze(baza, izbran, kol!, { sifra: null, kolicina: null }),
              )
            }
          >
            Dodaj
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {!nov && (
          <IzbiraIskanje
            label="Ident"
            hint="Poišči ident po šifri ali nazivu"
            placeholder="Šifra ali naziv ..."
            value={izbran}
            prikaz={izbranIdent ? `${izbranIdent.sifra} · ${izbranIdent.naziv ?? ""}` : ""}
            moznosti={moznosti}
            onChange={setIzbran}
          />
        )}
        {izbranIdent && !nov && !jeAktiven(izbranIdent.status) && <WarningText>Izbran ident ima status {izbranIdent.status ?? "brez statusa"}.</WarningText>}
        <FilterCheckbox label="Nov ident (še ni v ERP)" checked={nov} onChange={setNov} hint="Dodaj ident, ki ga je treba odpreti" />
        {nov && (
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <FilterPolje label="Naziv novega identa">
              <input className={VNOS} value={naziv} onChange={(e) => setNaziv(e.target.value)} title="Naziv novega identa" />
            </FilterPolje>
            <FilterPolje label="Klasifikat">
              <input className={`${VNOS} font-mono`} value={klasifikat} onChange={(e) => setKlasifikat(e.target.value)} title="Klasifikat novega identa (npr. 096, 097, 099)" />
            </FilterPolje>
          </div>
        )}
        <FilterPolje label="Količina">
          <input className={`${VNOS} w-28 text-right`} value={kolicina} onChange={(e) => setKolicina(e.target.value)} inputMode="decimal" title="Količina na en kos sestava" />
        </FilterPolje>
      </div>
    </Modal>
  );
}

function OknoNajdi({ baza, koren, onClose, potrdi }: { baza: Baza; koren: Vozel; onClose: () => void; potrdi: (k: Vozel, n: number) => void }) {
  const [najdi, setNajdi] = useState("");
  const [zamenjaj, setZamenjaj] = useState("");
  const zadetki = useMemo(() => najdiZamenjave(baza, koren, najdi, zamenjaj), [baza, koren, najdi, zamenjaj]);
  const [izkljuceni, setIzkljuceni] = useState<Set<string>>(new Set());
  const [noviDovoljeni, setNoviDovoljeni] = useState<Set<string>>(new Set());
  const izbran = (z: ZadetekZamenjave) => !izkljuceni.has(z.sifra) && (!!z.cilj || noviDovoljeni.has(z.sifra));
  const n = zadetki.filter(izbran).length;
  const sort = useRazvrscanje<ZadetekZamenjave, "sifra" | "naziv" | "poj" | "cilj">({ sifra: (z) => z.sifra, naziv: (z) => z.naziv, poj: (z) => z.pojavitev, cilj: (z) => z.cilj });

  function uporabi() {
    let k = koren;
    for (const z of zadetki.filter(izbran)) {
      k = posodobiVse(
        k,
        (x) => x !== k && x.sifra === z.sifra && !x.odstranjen,
        (x) => (z.cilj ? { ...vozelIzBaze(baza, z.cilj, x.kolicina, { sifra: x.izvorSifra, kolicina: x.izvorKolicina }), uid: x.uid } : { ...x, sifra: null, risp: null, naziv: z.ciljNaziv, kopijaOd: x.sifra }),
      );
    }
    potrdi(k, n);
  }

  return (
    <Modal
      open
      title="Najdi in zamenjaj v nazivih"
      onClose={onClose}
      sirina="max-w-5xl"
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri brez zamenjave" onClick={onClose}>
            Prekliči
          </Button>
          <Button variant="success" icon={Replace} hint="Zamenjaj izbrane idente v kosovnici" disabled={!n} onClick={uporabi}>
            Zamenjaj izbrane ({n})
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-600">
          Vpiši, kaj je pri novem izdelku drugače (npr. <b>400V/3N</b> → <b>230V/1N</b>, <b>OC-B-08</b> → <b>OC-B-10</b>, <b>UP1</b> → <b>UP2</b>). Aplikacija v kosovnici najde idente s tem besedilom v nazivu in
          poišče obstoječ ident z zamenjanim nazivom. Če ga ni, ga lahko označiš kot nov ident.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <FilterPolje label="Najdi v nazivu">
            <input className={VNOS} value={najdi} onChange={(e) => setNajdi(e.target.value)} placeholder="npr. 400V/3N" title="Besedilo, ki ga iščeš v nazivih" autoFocus />
          </FilterPolje>
          <FilterPolje label="Zamenjaj z">
            <input className={VNOS} value={zamenjaj} onChange={(e) => setZamenjaj(e.target.value)} placeholder="npr. 230V/1N" title="Besedilo, s katerim zamenjaš" />
          </FilterPolje>
        </div>
        {najdi.trim() && (
          <TabelaDrsnik className="max-h-[50vh] overflow-auto rounded-lg">
            <table className={TABELA}>
              <thead className="fp-thead">
                <tr>
                  <th className="px-2 py-2" />
                  <SortTh sort={sort} kljuc="sifra">Ident</SortTh>
                  <SortTh sort={sort} kljuc="naziv">Naziv → nov naziv</SortTh>
                  <SortTh sort={sort} kljuc="poj" desno>Pojavitev</SortTh>
                  <SortTh sort={sort} kljuc="cilj">Zamenjava</SortTh>
                </tr>
              </thead>
              <tbody>
                {sort.razvrsti(zadetki).map((z) => (
                  <tr key={z.sifra} className={izbran(z) ? "" : "text-ink-400"}>
                    <td>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-fines-500"
                        checked={izbran(z)}
                        title="Zamenjaj ta ident"
                        onChange={(e) => {
                          const vkl = e.target.checked;
                          setIzkljuceni((s) => {
                            const x = new Set(s);
                            if (vkl) x.delete(z.sifra);
                            else x.add(z.sifra);
                            return x;
                          });
                          if (!z.cilj)
                            setNoviDovoljeni((s) => {
                              const x = new Set(s);
                              if (vkl) x.add(z.sifra);
                              else x.delete(z.sifra);
                              return x;
                            });
                        }}
                      />
                    </td>
                    <td className="font-mono text-xs whitespace-nowrap">{z.sifra}</td>
                    <td>
                      <span className="block text-ink-500">{z.naziv}</span>
                      <span className="block font-semibold">{z.ciljNaziv}</span>
                    </td>
                    <td className="text-right tabular-nums">{z.pojavitev}</td>
                    <td className="whitespace-nowrap text-xs">
                      {z.cilj ? (
                        <span className={jeAktiven(z.ciljStatus) ? "text-ok-600" : "font-semibold text-warn-700"}>
                          <span className="font-mono">{z.cilj}</span> · {z.ciljStatus ?? "brez statusa"}
                        </span>
                      ) : (
                        <span className="font-semibold text-fines-600">ni identa - kljukica = nov ident</span>
                      )}
                    </td>
                  </tr>
                ))}
                {!zadetki.length && (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-ink-500">
                      V kosovnici ni identa s tem besedilom v nazivu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </TabelaDrsnik>
        )}
      </div>
    </Modal>
  );
}

// =====================================================================
// SPREMEMBE, NOVI IDENTI, KONTROLA
// =====================================================================

const BARVA_AKCIJE: Record<Sprememba["akcija"], string> = {
  Dodaj: "bg-ok-500 text-white",
  Odstrani: "bg-nok-500 text-white",
  Zamenjaj: "bg-sync-500 text-white",
  Količina: "bg-warn-400 text-ink-900",
};

function TabelaSprememb({ spremembe, pokazi }: { spremembe: Sprememba[]; pokazi: (uid: string) => void }) {
  const sort = useRazvrscanje<Sprememba, "akcija" | "iz" | "v" | "izk" | "vk">({
    akcija: (s) => s.akcija,
    iz: (s) => s.izSifra,
    v: (s) => s.vSifra,
    izk: (s) => s.izKolicina,
    vk: (s) => s.vKolicina,
  });
  const skupine = useMemo(() => {
    const m = new Map<string, Sprememba[]>();
    for (const s of spremembe) m.set(s.sestavUid, [...(m.get(s.sestavUid) ?? []), s]);
    return [...m.values()];
  }, [spremembe]);
  if (!spremembe.length) return <p className="p-4 text-center text-sm text-ink-500">Kosovnica je enaka predlogi - ni sprememb.</p>;
  return (
    <>
      <p className="text-xs text-ink-500">
        Postopek v ERP: kopiraj kosovnico predloge v nov izdelek, odpri nove idente (zavihek Novi identi, kopija od navedenega sestava), nato po sestavih naredi spodnje spremembe. Klik na vrstico pokaže postavko v drevesu.
      </p>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="akcija">Akcija</SortTh>
              <SortTh sort={sort} kljuc="iz">Iz (predloga)</SortTh>
              <SortTh sort={sort} kljuc="izk" desno>Kol.</SortTh>
              <SortTh sort={sort} kljuc="v">V (nova kosovnica)</SortTh>
              <SortTh sort={sort} kljuc="vk" desno>Kol.</SortTh>
            </tr>
          </thead>
          <tbody>
            {skupine.map((sk) => (
              <Fragment key={sk[0].sestavUid}>
                <tr className="border-l-4 border-ink-600 bg-ink-200">
                  <td colSpan={5} className="text-base">
                    <span className="font-mono font-bold">{sk[0].sestav}</span> <span className="font-semibold">{sk[0].sestavOpis}</span> <span className="text-sm text-ink-600">· {sk.length} sprememb</span>
                  </td>
                </tr>
                {sort.razvrsti(sk).map((s, i) => (
                  <tr key={`${s.uid}-${i}`} className="cursor-pointer" onClick={() => pokazi(s.uid)} title="Pokaži postavko v drevesu">
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${BARVA_AKCIJE[s.akcija]}`}>{s.akcija}</span>
                    </td>
                    <td>
                      {s.izSifra && <span className="font-mono text-xs">{s.izSifra}</span>}
                      <span className="block text-ink-600">{s.akcija === "Količina" ? "" : s.izNaziv}</span>
                    </td>
                    <td className="text-right tabular-nums">{formatNum(s.izKolicina)}</td>
                    <td>
                      {s.vSifra && <span className={`font-mono text-xs ${s.vSifra.startsWith("NOV") ? "font-bold text-fines-600" : ""}`}>{s.vSifra}</span>}
                      <span className="block">{s.vNaziv}</span>
                    </td>
                    <td className="text-right tabular-nums font-semibold">{formatNum(s.vKolicina)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </TabelaOkvir>
    </>
  );
}

function TabelaNovih({
  novi,
  baza,
  pokazi,
  preimenuj,
  uporabiObstojeci,
}: {
  novi: NovIdent[];
  baza: Baza;
  pokazi: (uid: string) => void;
  preimenuj: (uid: string, naziv: string) => void;
  uporabiObstojeci: (uid: string, sifra: string) => void;
}) {
  const sort = useRazvrscanje<NovIdent, "oznaka" | "naziv" | "klas" | "stars" | "kopija">({
    oznaka: (n) => n.oznaka,
    naziv: (n) => n.naziv,
    klas: (n) => n.klasifikat,
    stars: (n) => n.stars,
    kopija: (n) => n.kopijaOd,
  });
  return (
    <>
      <p className="text-xs text-ink-500">Identi, ki jih je treba odpreti v ERP. Sestav, ki je kopija obstoječega, v ERP odpri s kopiranjem navedenega identa in mu daj nov naziv.</p>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="oznaka">Oznaka</SortTh>
              <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
              <SortTh sort={sort} kljuc="klas">Klas.</SortTh>
              <SortTh sort={sort} kljuc="stars">V sestavu</SortTh>
              <SortTh sort={sort} kljuc="kopija">Kopija od</SortTh>
              <th className="px-2 py-2 text-left">Opozorila</th>
            </tr>
          </thead>
          <tbody>
            {sort.razvrsti(novi).map((n, i) => (
              <tr key={n.uid} className="align-top">
                <td className="whitespace-nowrap">
                  <button type="button" className="font-mono text-xs font-bold text-fines-600 hover:underline" title="Pokaži v drevesu" onClick={() => pokazi(n.uid)}>
                    {n.oznaka}
                  </button>
                </td>
                <td className="min-w-80">
                  {i === 0 && n.oznaka === novi[0].oznaka && !n.stars ? (
                    <span className="font-semibold">{n.naziv}</span>
                  ) : (
                    <input className="h-8 w-full rounded border border-ink-200 px-2 text-sm focus:border-fines-500 focus:outline-none" value={n.naziv} onChange={(e) => preimenuj(n.uid, e.target.value)} title="Naziv novega identa" />
                  )}
                </td>
                <td className="font-mono text-xs">{n.klasifikat}</td>
                <td className="font-mono text-xs whitespace-nowrap">{n.stars || "—"}</td>
                <td className="text-xs">
                  {n.kopijaOd && (
                    <>
                      <span className="font-mono">{n.kopijaOd}</span>
                      <span className="block text-ink-500">{baza.identi.get(n.kopijaOd)?.naziv}</span>
                    </>
                  )}
                </td>
                <td className="text-xs">
                  {n.enakObstojeci && (
                    <span className="mb-1 flex flex-wrap items-center gap-2 text-ok-600">
                      Enak sestav že obstaja: <span className="font-mono">{n.enakObstojeci}</span>
                      <Button variant="success" hint="Uporabi obstoječi sestav namesto novega" className="!h-8 !px-2 !text-xs" onClick={() => uporabiObstojeci(n.uid, n.enakObstojeci!)}>
                        Uporabi
                      </Button>
                    </span>
                  )}
                  {n.enakNaziv && n.stars && (
                    <span className="flex items-center gap-1 text-warn-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> Naziv je enak kot {n.enakNaziv} - preimenuj
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TabelaOkvir>
    </>
  );
}

function TabelaKontrole({ kontrola, pokazi }: { kontrola: Ugotovitev[]; pokazi: (uid: string) => void }) {
  const sort = useRazvrscanje<Ugotovitev, "res" | "pravilo" | "sestav" | "komp" | "opis">({
    res: (u) => RESNOST[u.resnost].red,
    pravilo: (u) => PRAVILA[u.koda].naslov,
    sestav: (u) => u.kosovnica,
    komp: (u) => u.komponenta,
    opis: (u) => u.opis,
  });
  if (!kontrola.length) return <SuccessText>Kontrola ni našla napak - pravila iz Analize kosovnic so izpolnjena.</SuccessText>;
  return (
    <>
      <p className="text-xs text-ink-500">Ista pravila kot v Analizi kosovnic, na novi kosovnici in novih / spremenjenih sestavih. »Manjka glede na sorodne« primerja z izdelki, sorodnimi predlogi.</p>
      <TabelaOkvir>
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="res">Resnost</SortTh>
              <SortTh sort={sort} kljuc="pravilo">Pravilo</SortTh>
              <SortTh sort={sort} kljuc="sestav">Sestav</SortTh>
              <SortTh sort={sort} kljuc="komp">Komponenta</SortTh>
              <SortTh sort={sort} kljuc="opis">Opis in zakaj</SortTh>
            </tr>
          </thead>
          <tbody>
            {sort.razvrsti(kontrola).map((u) => (
              <tr key={u.id} className="cursor-pointer align-top" onClick={() => pokazi(u.id.split("|")[0])} title="Pokaži sestav v drevesu">
                <td>
                  <ZnackaResnosti resnost={u.resnost} />
                </td>
                <td className="whitespace-nowrap font-semibold">{PRAVILA[u.koda].naslov}</td>
                <td className="font-mono text-xs whitespace-nowrap">{u.kosovnica}</td>
                <td>
                  {u.komponenta && <span className="font-mono text-xs">{u.komponenta}</span>}
                  <span className="block">{u.komponentaNaziv}</span>
                </td>
                <td className="min-w-64">
                  {u.opis}
                  {u.pojasnilo && <span className="block text-xs text-ink-500">{u.pojasnilo}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TabelaOkvir>
    </>
  );
}

