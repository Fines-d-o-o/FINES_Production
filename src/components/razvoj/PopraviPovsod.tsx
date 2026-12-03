"use client";

// RAZVOJ → Analiza kosovnic: "Popravi povsod". Iz ugotovitve (npr. 100-601.1012 Refresh ima 1 o-ring, vse Refresh 2)
// nastane pravilo: komponenta + pričakovano stanje + obseg (klasifikat, oznake naziva, osnovna šifra). Okno takoj
// pokaže vse kosovnice v obsegu (ustreza / popraviti), izvozi seznam popravkov za ERP in pravilo shrani - od takrat
// ga analiza preverja na vseh (tudi novih) kosovnicah. Seznam pravil je v zavihku »Pravila razvoja«.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Ban, Save, Wrench } from "lucide-react";
import type { Baza } from "@/lib/razvojKosovnice";
import { PRAVILA, oznake as oznakeNaziva, type Ugotovitev } from "@/lib/razvojAnaliza";
import {
  izklopiPravilo,
  kosovniceVObsegu,
  naloziPravila,
  opisPravila,
  osnovnaSifra,
  shraniPravilo,
  type KosovnicaVObsegu,
  type ObsegPravila,
  type PraviloRazvoja,
  type StanjeKosovnice,
} from "@/lib/razvojPravila";
import { formatNum } from "@/lib/stevila";
import { formatDatumUra } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { FilterCheckbox, FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { FilterChipsVec } from "@/components/ui/FilterChips";
import { Izvoz } from "@/components/ui/Izvoz";
import { Modal } from "@/components/ui/Modal";
import { ErrorText, WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaDrsnik, useRazvrscanje } from "@/components/ui/Tabela";
import { useToast } from "@/components/ui/Toast";
import { TABELA, prenesiExcel } from "./skupno";

type Ctx = {
  pravila: PraviloRazvoja[];
  /** Tabela še ni pripravljena (migracija 050) ali napaka pri branju. */
  napaka: string | null;
  /** Pravila so prebrana iz baze (vsaj enkrat). */
  nalozeno: boolean;
  popravi: (u: Ugotovitev) => void;
  izklopi: (p: PraviloRazvoja) => Promise<void>;
};

const PravilaCtx = createContext<Ctx>({ pravila: [], napaka: null, nalozeno: false, popravi: () => {}, izklopi: async () => {} });
export const usePravilaRazvoja = () => useContext(PravilaCtx);

const POLJE =
  "w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-base focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:text-sm";

export function PravilaProvider({ baza, children }: { baza: Baza; children: ReactNode }) {
  const obvesti = useToast();
  const [pravila, setPravila] = useState<PraviloRazvoja[]>([]);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [nalozeno, setNalozeno] = useState(false);
  const [okno, setOkno] = useState<Ugotovitev | null>(null);

  const osvezi = useCallback(
    () =>
      naloziPravila()
        .then((p) => {
          setPravila(p);
          setNapaka(null);
          setNalozeno(true);
        })
        .catch((e: Error) => setNapaka(/fp_kos_pravila/.test(e.message) ? "Tabela za pravila razvoja (»Popravi povsod«) še ne obstaja - zaženi migracijo 050_razvoj_pravila.sql." : e.message)),
    [],
  );
  useEffect(() => {
    void osvezi();
  }, [osvezi]);

  const izklopi = useCallback(
    async (p: PraviloRazvoja) => {
      try {
        await izklopiPravilo(p.id);
        obvesti("success", "Pravilo je izklopljeno.");
        await osvezi();
      } catch (e) {
        obvesti("error", (e as Error).message);
      }
    },
    [obvesti, osvezi],
  );
  const vrednost = useMemo<Ctx>(() => ({ pravila, napaka, nalozeno, popravi: setOkno, izklopi }), [pravila, napaka, nalozeno, izklopi]);

  return (
    <PravilaCtx.Provider value={vrednost}>
      {children}
      {okno && (
        <OknoPopraviPovsod
          baza={baza}
          u={okno}
          pravila={pravila}
          shranjevanje={!napaka}
          zapri={() => setOkno(null)}
          shrani={async (p) => {
            await shraniPravilo(p);
            obvesti("success", "Pravilo razvoja je shranjeno - preverja se na vseh kosovnicah v obsegu.");
            setOkno(null);
            await osvezi();
          }}
        />
      )}
    </PravilaCtx.Provider>
  );
}

/** Gumb pod opisom ugotovitve: samo kjer je jasno, kakšna bi morala biti kosovnica. */
export function GumbPopraviPovsod({ u }: { u: Ugotovitev }) {
  const { popravi } = usePravilaRazvoja();
  if (!u.predlog || !u.komponenta || u.pravilo) return null;
  return (
    <Button
      size="sm"
      variant="primary"
      icon={Wrench}
      hint="Poišči vse kosovnice z isto napako, seznam za ERP, shrani pravilo"
      onClick={(e) => {
        e.stopPropagation();
        popravi(u);
      }}
    >
      Popravi povsod
    </Button>
  );
}

// ---------------------------------------------------------------------
// Okno
// ---------------------------------------------------------------------

const STANJE: Record<StanjeKosovnice, { naslov: string; cls: string; hint: string }> = {
  popraviti: { naslov: "Popraviti", cls: "bg-nok-500 text-white", hint: "Kosovnica krši pravilo - na seznamu popravkov" },
  ustreza: { naslov: "Ustreza", cls: "bg-ok-500 text-white", hint: "Kosovnica že ustreza pravilu" },
  drugje: { naslov: "Preveri", cls: "bg-warn-400 text-ink-900", hint: "Komponente ni, a je v podsestavu ali ima del iste vrste - ni na seznamu popravkov" },
};

type Prikaz = "popraviti" | "vse";
type KljucVrstice = "sifra" | "naziv" | "zdaj" | "novo" | "stanje";

function OknoPopraviPovsod({
  baza,
  u,
  pravila,
  shranjevanje,
  zapri,
  shrani,
}: {
  baza: Baza;
  u: Ugotovitev;
  pravila: PraviloRazvoja[];
  shranjevanje: boolean;
  zapri: () => void;
  shrani: (p: ObsegPravila & { komponenta_naziv: string | null; opomba: string; vir: string | null }) => Promise<void>;
}) {
  const vir = baza.kosovnice.get(u.kosovnica);
  const virKlas = vir?.klasifikat ?? /^(\d{3})/.exec(u.kosovnica)?.[1] ?? null;
  const predlog = u.predlog!;
  // Oznake iz naziva vira (enočrkovne samo, če jih predlaga pravilo - npr. »L«)
  const ponujeneOznake = useMemo(
    () => [...new Set([...(predlog.oznake ?? []), ...[...oznakeNaziva(vir?.naziv)].filter((o) => o.length > 1)])],
    [vir?.naziv, predlog.oznake],
  );
  // Privzeti obseg je ozek: oznake, ki razložijo ugotovitev, sicer različice iste osnovne šifre. Neaktivna komponenta
  // ne sme biti nikjer. Sam klasifikat bi pri »manjka« zajel stotine kosovnic (sorodne so dokaz samo za podobne).
  const privzetaOsnova = !predlog.oznake?.length && u.koda !== "STATUS_NEAKTIVEN" ? osnovnaSifra(u.kosovnica) : null;
  const [o, setO] = useState<ObsegPravila>(() => ({
    komponenta: u.komponenta!,
    tip: predlog.tip,
    kolicina: predlog.tip === "kolicina" ? predlog.kolicina : null,
    obvezna: u.koda === "SOR_MANJKA" || u.koda === "SOR_OZNAKA",
    klasifikat: u.koda === "STATUS_NEAKTIVEN" ? null : virKlas,
    oznake: predlog.oznake ?? [],
    osnova: privzetaOsnova,
    samo_aktivne: true,
    zamenjava: null,
  }));
  const spremeni = (d: Partial<ObsegPravila>) => setO((x) => ({ ...x, ...d }));
  const [prikaz, setPrikaz] = useState<Prikaz>("popraviti");
  const [opomba, setOpomba] = useState("");
  const [shranjujem, setShranjujem] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);

  const veljavno = o.tip === "ne_sme" || (o.kolicina !== null && o.kolicina > 0);
  const vObsegu = useMemo(() => (veljavno ? kosovniceVObsegu(baza, { ...o, komponenta_naziv: u.komponentaNaziv }) : []), [baza, o, veljavno, u.komponentaNaziv]);
  const n = (s: StanjeKosovnice) => vObsegu.filter((r) => r.stanje === s).length;
  const popraviti = vObsegu.filter((r) => r.stanje === "popraviti");
  const virJeVObsegu = vObsegu.some((r) => r.sifra === u.kosovnica);
  const obstojeca = pravila.filter((p) => p.komponenta === u.komponenta);
  // Široko pravilo (veliko popravkov ali obseg brez oznak in osnove) je treba izrecno potrditi
  const siroko = popraviti.length > 20 || (o.tip === "kolicina" && !o.oznake.length && !o.osnova);
  const [potrjenoSiroko, setPotrjenoSiroko] = useState(false);
  const zamenjavaNaziv = o.zamenjava ? baza.identi.get(o.zamenjava.trim())?.naziv : undefined;

  const sort = useRazvrscanje<KosovnicaVObsegu, KljucVrstice>({
    sifra: (r) => r.sifra,
    naziv: (r) => r.naziv,
    zdaj: (r) => r.zdaj,
    novo: (r) => r.novo,
    stanje: (r) => r.stanje,
  });
  const vrstice = sort.razvrsti(prikaz === "vse" ? vObsegu : popraviti);

  const izvozi = () =>
    prenesiExcel(
      [
        {
          ime: "Seznam popravkov za ERP",
          vrstice: [
            ["Kosovnica", "Naziv kosovnice", "Komponenta", "Naziv komponente", "Zdaj", "Novo", "Sprememba", "Pravilo"],
            ...popraviti.map((r) => [
              r.sifra,
              r.naziv,
              o.komponenta,
              u.komponentaNaziv,
              r.zdaj,
              r.novo,
              o.tip === "ne_sme" ? (o.zamenjava ? `Zamenjaj z ${o.zamenjava}` : "Odstrani") : r.zdaj === null ? "Dodaj" : "Spremeni količino",
              opisPravila(o),
            ]),
          ],
          sirine: [16, 44, 14, 40, 8, 8, 22, 60],
        },
      ],
      `Popravki ${o.komponenta}`,
    );

  return (
    <Modal
      open
      title={`Popravi povsod · ${u.komponenta}`}
      onClose={zapri}
      sirina="max-w-5xl"
      noga={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="neutral" hint="Zapri brez shranjevanja" onClick={zapri}>
            Prekliči
          </Button>
          <Button
            variant="success"
            icon={Save}
            hint={!shranjevanje ? "Najprej zaženi migracijo 050" : !opomba.trim() ? "Najprej vpiši, zakaj pravilo velja" : siroko && !potrjenoSiroko ? "Najprej potrdi široko pravilo" : "Shrani pravilo - analiza ga preverja na vseh kosovnicah v obsegu"}
            disabled={!shranjevanje || !veljavno || !opomba.trim() || shranjujem || (siroko && !potrjenoSiroko)}
            onClick={async () => {
              setShranjujem(true);
              try {
                await shrani({ ...o, komponenta_naziv: u.komponentaNaziv, opomba, vir: u.kosovnica });
              } catch (e) {
                setNapaka((e as Error).message);
                setShranjujem(false);
              }
            }}
          >
            Shrani kot pravilo razvoja
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2">
          <div className="font-semibold">
            {PRAVILA[u.koda].naslov} · <span className="font-mono text-xs">{u.kosovnica}</span> {vir?.naziv}
          </div>
          <div>
            <span className="font-mono text-xs">{u.komponenta}</span> {u.komponentaNaziv}
          </div>
          <div className="text-ink-600">{u.opis}</div>
        </div>

        <FilterVrstica>
          <FilterPreklopnik
            label="Pravilo"
            value={o.tip}
            onChange={(v) => spremeni({ tip: v, kolicina: v === "kolicina" ? (o.kolicina ?? (predlog.tip === "kolicina" ? predlog.kolicina : 1)) : o.kolicina })}
            options={[
              { value: "kolicina", label: "Količina", hint: "Komponenta mora biti v kosovnici v tej količini" },
              { value: "ne_sme", label: "Ne sme biti", hint: "Komponenta ne sme biti v kosovnicah v obsegu" },
            ]}
          />
          {o.tip === "kolicina" ? (
            <>
              <FilterPolje label="Mora biti">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={o.kolicina ?? ""}
                  onChange={(e) => spremeni({ kolicina: e.target.value === "" ? null : Number(e.target.value) })}
                  title="Pričakovana količina komponente v kosovnici"
                  className={`${POLJE} h-10 w-28 text-right tabular-nums`}
                />
              </FilterPolje>
              <FilterCheckbox
                naslov="Brez komponente"
                label="Mora jo imeti"
                checked={o.obvezna}
                onChange={(v) => spremeni({ obvezna: v })}
                hint="Tudi kosovnica, ki komponente nima, je na seznamu popravkov (dodaj)"
                info="Vklopljeno: vsaka kosovnica v obsegu mora imeti komponento (npr. vse peči Refresh 2 o-ringa). Izklopljeno: pravilo popravi samo količino tam, kjer komponenta že je. Če ima kosovnica namesto nje del iste vrste ali jo ima v podsestavu, je označena »Preveri« in ni na seznamu."
              />
            </>
          ) : (
            <FilterPolje label="Zamenjaj z (neobvezno)">
              <input
                value={o.zamenjava ?? ""}
                onChange={(e) => spremeni({ zamenjava: e.target.value || null })}
                placeholder="šifra identa"
                title="Ident, ki naj nadomesti komponento - samo za seznam popravkov"
                className={`${POLJE} h-10 w-40 font-mono`}
              />
              {o.zamenjava && <span className={`mt-1 block text-xs ${zamenjavaNaziv ? "text-ink-500" : "text-nok-600"}`}>{zamenjavaNaziv ?? "Ident ni v šifrantu"}</span>}
            </FilterPolje>
          )}
        </FilterVrstica>

        <div className="flex flex-col gap-2 rounded-lg border border-ink-200 p-3">
          <div className="font-semibold">Za katere kosovnice velja</div>
          <FilterVrstica>
            <FilterPreklopnik
              label="Klasifikat"
              value={o.klasifikat ? "isti" : "vsi"}
              onChange={(v) => spremeni({ klasifikat: v === "isti" ? virKlas : null })}
              options={[
                { value: "isti", label: `Samo ${virKlas ?? "isti"}`, hint: `Samo kosovnice klasifikata ${virKlas}${virKlas === "100" ? " (in unikati 110 / prototipi 111)" : ""}` },
                { value: "vsi", label: "Vsi", hint: "Kosovnice vseh klasifikatov" },
              ]}
            />
            <FilterCheckbox
              naslov="Osnovna šifra"
              label={`Samo ${osnovnaSifra(u.kosovnica)}.*`}
              checked={!!o.osnova}
              onChange={(v) => spremeni({ osnova: v ? osnovnaSifra(u.kosovnica) : null })}
              hint={`Samo različice osnovne šifre ${osnovnaSifra(u.kosovnica)}`}
            />
            <FilterCheckbox
              naslov="Status"
              label="Samo aktivne"
              checked={o.samo_aktivne}
              onChange={(v) => spremeni({ samo_aktivne: v })}
              hint="Samo kosovnice aktivnih identov"
            />
          </FilterVrstica>
          {ponujeneOznake.length > 0 && (
            <FilterPolje label="Naziv kosovnice mora vsebovati (oznake iz naziva vira)">
              <FilterChipsVec items={ponujeneOznake} value={o.oznake} onChange={(v) => spremeni({ oznake: v })} hintPrefix="Pogoj: naziv vsebuje" />
            </FilterPolje>
          )}
          <p className="text-xs text-ink-600">
            Pravilo: <b>{opisPravila(o)}</b>
          </p>
          {u.koda === "DRUZINA" && <WarningText>Del za drug model je lahko pravilen v drugih družinah - obseg zoži z oznakami ali osnovno šifro in preveri seznam.</WarningText>}
          {siroko && veljavno && (
            <div className="flex flex-col gap-2 rounded-lg border border-warn-500 bg-warn-50 px-3 py-2 text-xs">
              <span>
                <b>Široko pravilo:</b> {formatNum(popraviti.length)} kosovnic za popravek
                {o.tip === "kolicina" && !o.oznake.length && !o.osnova ? " in obseg brez oznak ali osnovne šifre - velja za vse kosovnice klasifikata" : ""}. Sorodne so dokaz samo za podobne
                kosovnice; zoži obseg ali preglej seznam.
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2" title="Potrdi, da pravilo res velja za vse kosovnice na seznamu">
                <input type="checkbox" checked={potrjenoSiroko} onChange={(e) => setPotrjenoSiroko(e.target.checked)} className="h-4 w-4 accent-fines-500" />
                Seznam sem pregledal, pravilo velja za vse
              </label>
            </div>
          )}
          {!virJeVObsegu && veljavno && <WarningText>Kosovnica {u.kosovnica}, iz katere pravilo nastaja, ni v obsegu - preveri izbor.</WarningText>}
        </div>

        {obstojeca.length > 0 && (
          <div className="rounded-lg border border-sync-500/30 bg-sync-50 px-3 py-2 text-xs">
            <b>Za to komponento že velja:</b>
            {obstojeca.map((p) => (
              <span key={p.id} className="block">
                {opisPravila(p)} - {p.opomba} <span className="text-ink-500">({p.avtor} · {formatDatumUra(p.created_at)})</span>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <FilterPreklopnik
            label="Kosovnice v obsegu"
            value={prikaz}
            onChange={setPrikaz}
            options={[
              { value: "popraviti", label: "Popraviti", hint: "Samo kosovnice, ki kršijo pravilo", stevilo: n("popraviti") },
              { value: "vse", label: "Vse", hint: "Vse kosovnice v obsegu (popraviti, ustreza, preveri)", stevilo: vObsegu.length },
            ]}
          />
          <span className="pb-2 text-xs text-ink-500">
            Ustreza: <b>{formatNum(n("ustreza"))}</b> · preveri: <b>{formatNum(n("drugje"))}</b>
          </span>
          <div className="ml-auto">
            <Izvoz
              spomin="razvoj-popravi-povsod"
              formati={[{ koda: "xlsx", label: "Excel (.xlsx)", hint: "Seznam popravkov za ERP (kosovnice, ki jih je treba popraviti)", akcija: izvozi, disabled: !popraviti.length, zakaj: "Ni kosovnic za popravek" }]}
            />
          </div>
        </div>
        <TabelaDrsnik className="max-h-[40vh] overflow-auto rounded-lg border border-ink-200 bg-white">
          <table className={TABELA}>
            <thead className="fp-thead sticky top-0 z-10">
              <tr>
                <SortTh sort={sort} kljuc="sifra">Kosovnica</SortTh>
                <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
                <SortTh sort={sort} kljuc="zdaj" desno hint="Količina komponente v kosovnici zdaj (prazno = je ni)">Zdaj</SortTh>
                <SortTh sort={sort} kljuc="novo" desno hint="Količina po pravilu (prazno = odstrani)">Novo</SortTh>
                <SortTh sort={sort} kljuc="stanje">Stanje</SortTh>
              </tr>
            </thead>
            <tbody>
              {vrstice.map((r) => (
                <tr key={r.sifra} className={r.sifra === u.kosovnica ? "bg-fines-50" : ""}>
                  <td className="font-mono text-xs whitespace-nowrap">{r.sifra}</td>
                  <td className="min-w-64">
                    {r.naziv}
                    {!r.aktivna && <span className="ml-1 text-xs text-ink-500">(neaktivna)</span>}
                    {r.opomba && <span className="block text-xs text-ink-500">{r.opomba}</span>}
                  </td>
                  <td className="text-right tabular-nums">{r.zdaj === null ? "" : formatNum(r.zdaj)}</td>
                  <td className="text-right tabular-nums font-bold">{r.novo === null ? (o.zamenjava ? `→ ${o.zamenjava}` : "odstrani") : formatNum(r.novo)}</td>
                  <td>
                    <span title={STANJE[r.stanje].hint} className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${STANJE[r.stanje].cls}`}>
                      {STANJE[r.stanje].naslov}
                    </span>
                  </td>
                </tr>
              ))}
              {!vrstice.length && (
                <tr>
                  <td colSpan={5} className="!py-4 text-center text-ink-500">
                    {!veljavno ? "Vpiši količino." : prikaz === "popraviti" ? "Nobena kosovnica v obsegu ne krši pravila." : "V obsegu ni kosovnic."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TabelaDrsnik>

        <FilterPolje label="Zakaj pravilo velja * (za shranjevanje)">
          <textarea
            value={opomba}
            onChange={(e) => setOpomba(e.target.value)}
            rows={2}
            placeholder="npr. peči Refresh imajo dvojno tesnilo vrat - 2 o-ringa"
            title="Kratko pojasnilo - vidijo ga vsi v razvoju, izpiše se pri vsaki kršitvi"
            className={POLJE}
          />
        </FilterPolje>
        <p className="text-xs text-ink-500">
          Shranjeno pravilo analiza preverja na vseh kosovnicah v obsegu - tudi na novih in na osnutkih v Generiranju. Kršitve so v kartici »Pravila razvoja«, ugotovitve analize o tej
          komponenti v teh kosovnicah pa se ne prikazujejo več (o njih je odločilo pravilo). Izklopiš ga v zavihku »Pravila razvoja«.
        </p>
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Zavihek "Pravila razvoja"
// ---------------------------------------------------------------------

type VrsticaPravila = { p: PraviloRazvoja; vObsegu: number; popraviti: KosovnicaVObsegu[] };
type KljucPravila = "komponenta" | "pravilo" | "obseg" | "popraviti" | "avtor" | "datum";

export function SeznamPravil({ baza, odpri }: { baza: Baza; odpri: (sifra: string) => void }) {
  const { pravila, napaka, izklopi } = usePravilaRazvoja();
  const [izklapljam, setIzklapljam] = useState<PraviloRazvoja | null>(null);
  const vrstice = useMemo<VrsticaPravila[]>(
    () =>
      pravila.map((p) => {
        const v = kosovniceVObsegu(baza, p);
        return { p, vObsegu: v.length, popraviti: v.filter((r) => r.stanje === "popraviti") };
      }),
    [baza, pravila],
  );
  const sort = useRazvrscanje<VrsticaPravila, KljucPravila>({
    komponenta: (r) => r.p.komponenta,
    pravilo: (r) => opisPravila(r.p),
    obseg: (r) => r.vObsegu,
    popraviti: (r) => r.popraviti.length,
    avtor: (r) => r.p.avtor,
    datum: (r) => r.p.created_at,
  });
  const prikaz = sort.razvrsti(vrstice);

  const izvozi = () =>
    prenesiExcel(
      [
        {
          ime: "Seznam popravkov za ERP",
          vrstice: [
            ["Kosovnica", "Naziv kosovnice", "Komponenta", "Naziv komponente", "Zdaj", "Novo", "Sprememba", "Pravilo", "Zakaj"],
            ...vrstice.flatMap(({ p, popraviti }) =>
              popraviti.map((r) => [
                r.sifra,
                r.naziv,
                p.komponenta,
                p.komponenta_naziv,
                r.zdaj,
                r.novo,
                p.tip === "ne_sme" ? (p.zamenjava ? `Zamenjaj z ${p.zamenjava}` : "Odstrani") : r.zdaj === null ? "Dodaj" : "Spremeni količino",
                opisPravila(p),
                p.opomba,
              ]),
            ),
          ],
          sirine: [16, 44, 14, 40, 8, 8, 22, 60, 40],
        },
        {
          ime: "Pravila razvoja",
          vrstice: [
            ["Komponenta", "Naziv komponente", "Pravilo", "V obsegu", "Popraviti", "Zakaj", "Vir", "Avtor", "Ustvarjeno"],
            ...vrstice.map(({ p, vObsegu, popraviti }) => [p.komponenta, p.komponenta_naziv, opisPravila(p), vObsegu, popraviti.length, p.opomba, p.vir, p.avtor, formatDatumUra(p.created_at)]),
          ],
          sirine: [14, 40, 60, 10, 10, 40, 16, 24, 18],
        },
      ],
      "Pravila razvoja",
    );

  if (napaka) return <WarningText>{napaka}</WarningText>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <p className="min-w-[min(100%,18rem)] flex-1 text-sm text-ink-600">
          Pravila, shranjena s »Popravi povsod« pod ugotovitvijo. Vsako se preverja na vseh kosovnicah v svojem obsegu (tudi novih in osnutkih v Generiranju); kršitve so v kartici »Pravila
          razvoja«. Ko so vse kosovnice popravljene v ERP, je »Popraviti« 0 - pravilo lahko ostane kot varovalka.
        </p>
        <Izvoz
          spomin="razvoj-pravila"
          formati={[{ koda: "xlsx", label: "Excel (.xlsx)", hint: "Seznam popravkov za ERP po vseh pravilih + seznam pravil", akcija: izvozi, disabled: !vrstice.length, zakaj: "Ni shranjenih pravil" }]}
        />
      </div>
      <TabelaDrsnik className="overflow-x-auto rounded-lg border border-ink-200 bg-white">
        <table className={TABELA}>
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="komponenta">Komponenta</SortTh>
              <SortTh sort={sort} kljuc="pravilo">Pravilo in obseg</SortTh>
              <SortTh sort={sort} kljuc="obseg" desno hint="Kosovnic v obsegu pravila (s komponento oz. ki jo morajo imeti)">V obsegu</SortTh>
              <SortTh sort={sort} kljuc="popraviti" desno hint="Kosovnic, ki kršijo pravilo">Popraviti</SortTh>
              <SortTh sort={sort} kljuc="avtor">Avtor</SortTh>
              <SortTh sort={sort} kljuc="datum">Ustvarjeno</SortTh>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {prikaz.map(({ p, vObsegu, popraviti }) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">
                  <span className="font-mono text-xs">{p.komponenta}</span>
                  <span className="block min-w-48 whitespace-normal">{p.komponenta_naziv}</span>
                </td>
                <td className="min-w-64">
                  <b>{opisPravila(p)}</b>
                  <span className="block text-xs text-ink-600">{p.opomba}</span>
                  {p.vir && (
                    <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-ink-500">
                      Nastalo iz
                      <Button size="sm" variant="neutral" hint={`Odpri kosovnico ${p.vir}`} onClick={() => odpri(p.vir!)}>
                        {p.vir}
                      </Button>
                    </span>
                  )}
                </td>
                <td className="text-right tabular-nums">{formatNum(vObsegu)}</td>
                <td className={`text-right tabular-nums font-bold ${popraviti.length ? "text-nok-600" : "text-ok-600"}`}>{formatNum(popraviti.length)}</td>
                <td className="whitespace-nowrap text-xs">{p.avtor}</td>
                <td className="whitespace-nowrap text-xs">{formatDatumUra(p.created_at)}</td>
                <td className="text-right">
                  <Button size="sm" variant="danger" icon={Ban} hint="Izklopi pravilo - ne preverja se več" onClick={() => setIzklapljam(p)}>
                    Izklopi
                  </Button>
                </td>
              </tr>
            ))}
            {!prikaz.length && (
              <tr>
                <td colSpan={7} className="!py-6 text-center text-ink-500">
                  Ni shranjenih pravil. Pravilo nastane z gumbom »Popravi povsod« pod ugotovitvijo (količina od sorodnih, z isto oznako, manjkajoča komponenta, del za drug model ...).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TabelaDrsnik>
      {izklapljam && (
        <Modal
          open
          title="Izklopi pravilo"
          onClose={() => setIzklapljam(null)}
          noga={
            <div className="flex justify-end gap-2">
              <Button variant="neutral" hint="Pravilo ostane" onClick={() => setIzklapljam(null)}>
                Prekliči
              </Button>
              <Button
                variant="danger"
                icon={Ban}
                hint="Izklopi pravilo"
                onClick={async () => {
                  await izklopi(izklapljam);
                  setIzklapljam(null);
                }}
              >
                Izklopi
              </Button>
            </div>
          }
        >
          <p className="text-sm">
            Pravilo <b>{opisPravila(izklapljam)}</b> se ne bo več preverjalo. Ugotovitve analize o tej komponenti se spet prikažejo.
          </p>
        </Modal>
      )}
    </div>
  );
}
