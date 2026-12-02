"use client";

import { useMemo, useState, type MouseEvent } from "react";
import type { Vozlisce, ZalogaKosa } from "@/lib/kosovnice";
import { izberiPredelavo, izracunajPredelavo, opozorilaPredelave, razstaviVrni, UKREP_OZNAKA, type BarvanjeVrstica, type Predelava, type PredelavaVrstica, type Ukrep, type VrniVrstica } from "@/lib/predelava";
import { formatNum } from "@/lib/stevila";
import { asciiIme } from "@/lib/prenos";
import { Button } from "@/components/ui/Button";
import { FilterCheckbox, FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { WarningText } from "@/components/ui/Notice";
import { Izvoz } from "@/components/ui/Izvoz";
import { Podrazdelek } from "@/components/ui/Podrazdelek";
import { SortTh, TabelaOkvir, useRazvrscanje } from "@/components/ui/Tabela";

const VRSTA_VRNI: Record<VrniVrstica["vrsta"], string> = { vrni: "Vrni", barvan: "Barvan kos", presodi: "Presodi", izkljuceno: "Izključeno" };
const UKREP_BARVA: Record<Ukrep, string> = { skladisce: "bg-ok-50 text-ok-600", nabava: "bg-nok-50 text-nok-600", proizvodnja: "bg-sync-50 text-sync-600", barvanje: "bg-warn-50 text-warn-700", sestav: "bg-ink-100 text-ink-600" };
const tabela = "w-full text-xs [&_td]:px-2 [&_td]:py-1.5 [&_tbody_tr]:border-b [&_tbody_tr]:border-ink-100";
const kljukica = "h-3.5 w-3.5 cursor-pointer align-middle accent-fines-500";
const PRAZNO = { brez: new Set<number>(), rocno: new Map<number, boolean>(), razstavi: new Set<number>() };

const stevec = (t: string) => <span className="shrink-0 text-xs text-ink-500">{t}</span>;
/** Dvojni klik na kljukici ali šifri ni "samo ta". */
const naKontroli = (e: MouseEvent) => (e.target as HTMLElement).closest("input, button") !== null;
/** Dvojni klik ne označi besedila v vrstici. */
const brezOznacevanja = (e: MouseEvent) => { if (e.detail > 1 && !naKontroli(e)) e.preventDefault(); };

/** Drobna izbira pri celem sestavu: vrni cel (en ident) ali po delih. */
function NacinVracila({ poDelih, onChange }: { poDelih: boolean; onChange: (poDelih: boolean) => void }) {
  const gumb = (v: boolean, t: string, hint: string) => <button type="button" title={hint} onClick={() => onChange(v)} className={`px-1.5 py-0.5 text-[11px] font-semibold ${poDelih === v ? "bg-fines-500 text-white" : "bg-white text-ink-600 hover:bg-ink-50"}`}>{t}</button>;
  return <span className="inline-flex overflow-hidden rounded border border-ink-200 align-middle">{gumb(false, "Cel", "Vrni cel sestav kot en ident")}{gumb(true, "Po delih", "Razstavi in vrni vsak del posebej")}</span>;
}

type Drevo = { stars: (id: number) => number | null; otroci: (id: number | null) => number[]; potomci: (id: number) => number[] };
function drevo(vrstice: { id: number; stars: number | null }[]): Drevo {
  const stars = new Map(vrstice.map(r => [r.id, r.stars])), otroci = new Map<number | null, number[]>();
  for (const r of vrstice) otroci.set(r.stars, [...(otroci.get(r.stars) ?? []), r.id]);
  const potomci = (id: number): number[] => (otroci.get(id) ?? []).flatMap(o => [o, ...potomci(o)]);
  return { stars: id => stars.get(id) ?? null, otroci: id => otroci.get(id) ?? [], potomci };
}

export function PredelavaKosovnic({ ident1, ident2, zaloga, poisci }: { ident1: Vozlisce; ident2: Vozlisce; zaloga: Map<string, ZalogaKosa>; poisci: (s: string) => void }) {
  const [smer, setSmer] = useState("21"), [kolicina, setKolicina] = useState("1"), [izkljuci, setIzkljuci] = useState<string[]>([]);
  const [polizdelkiCeli, setPolizdelkiCeli] = useState(true), [nalog, setNalog] = useState(""), [komentar, setKomentar] = useState("");
  const qty = Number(kolicina), veljavno = Number.isSafeInteger(qty) && qty > 0 && qty <= 10000;
  const [vir, cilj] = smer === "12" ? [ident1, ident2] : [ident2, ident1];
  const rezultat = useMemo(() => veljavno ? izracunajPredelavo(vir, cilj, qty, zaloga, izkljuci, polizdelkiCeli) : null, [vir, cilj, qty, veljavno, zaloga, izkljuci, polizdelkiCeli]);
  const opozorila = useMemo(() => opozorilaPredelave(ident1, ident2), [ident1, ident2]);
  // Izbira je samo predogled za izpis: ne shrani se, ob drugi primerjavi se ponastavi.
  const kljuc = `${vir.sifra}>${cilj.sifra}|${izkljuci.join()}|${polizdelkiCeli}`;
  const [izbira, setIzbira] = useState({ kljuc: "", ...PRAZNO });
  const { brez, rocno, razstavi } = izbira.kljuc === kljuc ? izbira : PRAZNO;
  const izbran = useMemo(() => rezultat ? izberiPredelavo(rezultat, brez, rocno, razstavi) : null, [rezultat, brez, rocno, razstavi]);
  const dP = useMemo(() => drevo(rezultat?.vrstice ?? []), [rezultat]), dV = useMemo(() => drevo(rezultat?.vrni ?? []), [rezultat]);
  const moznosti = useMemo(() => {
    const vsi = (n: Vozlisce): Vozlisce[] => [n, ...n.otroci.flatMap(vsi)];
    const a = new Set(vsi(ident1).map(n => n.sifra));
    return new Map(vsi(ident2).filter(n => a.has(n.sifra)).map(n => [n.sifra, n.naziv]));
  }, [ident1, ident2]);
  const sort = useRazvrscanje<PredelavaVrstica, "sifra" | "naziv" | "potreba" | "zaloga" | "prevzem" | "preostalo" | "ukrep" | "opomba">({ sifra: r => r.sifra, naziv: r => r.naziv, potreba: r => r.potreba, zaloga: r => r.zaloga?.razpolozljiva, prevzem: r => r.prevzem, preostalo: r => r.sestavi + r.manjka, ukrep: r => UKREP_OZNAKA[r.ukrep], opomba: r => r.opomba });
  const sortB = useRazvrscanje<BarvanjeVrstica, "sifra" | "naziv" | "izvor" | "kolicina" | "vrsta">({ sifra: r => r.sifra, naziv: r => r.naziv, izvor: r => r.izvor, kolicina: r => r.kolicina, vrsta: r => r.vrsta });
  const sortV = useRazvrscanje<VrniVrstica, "sifra" | "naziv" | "kolicina" | "vrsta" | "opomba">({ sifra: r => r.sifra, naziv: r => r.naziv, kolicina: r => r.kolicina, vrsta: r => VRSTA_VRNI[r.vrsta], opomba: r => r.opomba });
  const razvrstiP = (v: PredelavaVrstica[], stars: number | null = null): PredelavaVrstica[] => sort.razvrsti(v.filter(r => r.stars === stars)).flatMap(r => [r, ...razvrstiP(v, r.id)]);
  const razvrstiV = (v: VrniVrstica[], stars: number | null = null): VrniVrstica[] => sortV.razvrsti(v.filter(r => r.stars === stars)).flatMap(r => [r, ...razvrstiV(v, r.id)]);
  const vrstice = razvrstiP(rezultat?.vrstice ?? []), vrni = razvrstiV(rezultat ? razstaviVrni(rezultat.vrni, razstavi) : []), barvanje = sortB.razvrsti(rezultat?.barvanje ?? []);
  const izloceno = izbran?.izloceno ?? new Set<number>(), ostane = izbran?.ostane ?? new Set<number>();
  const namesto = new Map(izbran?.izpusceno.vrni.map(r => [r.id, r.namesto]) ?? []);

  function spremeni(f: (brez: Set<number>, rocno: Map<number, boolean>, razstavi: Set<number>) => void) {
    const b = new Set(brez), r = new Map(rocno), z = new Set(razstavi);
    f(b, r, z);
    setIzbira({ kljuc, brez: b, rocno: r, razstavi: z });
  }
  const nacin = (id: number, poDelih: boolean) => spremeni((_, __, z) => { if (poDelih) z.add(id); else z.delete(id); });
  /** Vključi vrstico: izključene prednike odpre, njihove ostale otroke pa pusti izključene. */
  function vkljuci(b: Set<number>, id: number) {
    const pot: number[] = [];
    for (let x: number | null = id; x !== null; x = dP.stars(x)) pot.unshift(x);
    const i = pot.findIndex(x => b.has(x));
    if (i >= 0) for (let j = i; j < pot.length - 1; j++) {
      b.delete(pot[j]);
      for (const s of dP.otroci(pot[j])) if (s !== pot[j + 1]) b.add(s);
    }
    b.delete(id);
    for (const o of dP.potomci(id)) b.delete(o);
  }
  const izkljuciVrstico = (b: Set<number>, id: number) => { b.add(id); for (const o of dP.potomci(id)) b.delete(o); };
  const preklopiPotrebo = (id: number) => spremeni(b => izloceno.has(id) ? vkljuci(b, id) : izkljuciVrstico(b, id));
  const samoTaPotreba = (id: number) => spremeni(b => { vkljuci(b, id); for (const s of dP.otroci(dP.stars(id))) if (s !== id) izkljuciVrstico(b, s); });
  const nastaviVrni = (r: Map<number, boolean>, id: number, ostaneV: boolean) => { for (const x of [id, ...dV.potomci(id)]) r.set(x, ostaneV); };
  /** Vrnjen del mora imeti vrnjene sestave nad sabo (sicer bi izpadel iz izpisa);
   * ostali deli teh sestavov ostanejo, kot so bili. */
  function odpriPrednike(r: Map<number, boolean>, id: number) {
    for (let x = id, s = dV.stars(id); s !== null; x = s, s = dV.stars(s)) {
      if (!ostane.has(s)) break;
      r.set(s, false);
      for (const o of dV.otroci(s)) if (o !== x) for (const y of [o, ...dV.potomci(o)]) r.set(y, ostane.has(y));
    }
  }
  const preklopiVrni = (id: number) => spremeni((_, r) => {
    if (ostane.has(id)) odpriPrednike(r, id);
    nastaviVrni(r, id, !ostane.has(id));
  });
  const samoTaVrni = (id: number) => spremeni((_, r) => {
    odpriPrednike(r, id);
    for (const o of dV.otroci(dV.stars(id))) nastaviVrni(r, o, o !== id);
  });

  /** Izvoz prikazane smeri z izbiro na zaslonu (odkljukano, cel / po delih) in razvrščanjem. */
  async function izvozi(format: "pdf" | "xlsx") {
    if (!veljavno || !rezultat) return;
    const p: Predelava = izberiPredelavo(rezultat, brez, rocno, razstavi);
    p.vrstice = razvrstiP(p.vrstice); p.vrni = razvrstiV(p.vrni); p.barvanje = sortB.razvrsti(p.barvanje);
    if (format === "pdf") return (await import("@/lib/predelavaPdf")).prenesiPredelavoPdf(p, nalog, komentar);
    const { prenesiPredelavoExcel } = await import("@/lib/predelavaExcel");
    await prenesiPredelavoExcel(p, `${asciiIme(`Predelava_${p.vir}_v_${p.cilj}_${qty}kos${nalog.trim() ? `_${nalog.trim()}` : ""}`)}.xlsx`, nalog.trim(), komentar);
  }
  const zakajNe = "Vnesi veljavno količino predelave";
  const sifra = (s: string) => <button type="button" title="Poišči komponento v obeh izvornih kosovnicah" onClick={() => poisci(s)} className="font-mono text-fines-600 underline decoration-dotted">{s}</button>;
  const naziv = (r: { nivo: number; naziv: string; pot: string }, precrtan: boolean) => <td title={r.pot} className="min-w-72"><span style={{ paddingLeft: `${(r.nivo - 1) * 14}px` }}>{r.nivo > 1 ? "└ " : ""}<span className={precrtan ? "line-through" : ""}>{r.naziv}</span><small className="ml-1 text-ink-500">N{r.nivo}</small></span></td>;
  const ponastavi = (n: number, akcija: () => void) => n > 0 && <button type="button" onClick={akcija} title="Vrni privzeto izbiro" className="shrink-0 text-xs text-fines-600 underline decoration-dotted">Ponastavi</button>;
  const nIzlocenih = izloceno.size, zaVracilo = vrni.filter(r => !r.sestav && !r.vSestavu), nVrni = zaVracilo.filter(r => !ostane.has(r.id)).length;
  return <section className="fp-card min-w-0 p-3 sm:p-4">
    <div className="mb-3 flex flex-wrap items-start gap-3"><div className="min-w-[min(100%,18rem)] flex-1"><h3 className="font-bold">Kaj potrebujem za predelavo?</h3><p className="text-sm text-ink-500">Imam {vir.sifra} → potrebujem {cilj.sifra}. Skupnih uporabnih delov ne naročaj ponovno, ostanek odmontiraj in vrni.</p></div><Izvoz spomin="predelava" formati={[{ koda: "pdf", label: "PDF za proizvodnjo", hint: "Prenesi dokument predelave za proizvodnjo (potrebujem, odmontiraj, barvanje)", akcija: () => izvozi("pdf"), disabled: !veljavno, zakaj: zakajNe }, { koda: "xlsx", label: "Excel (.xlsx)", hint: "Prenesi izpis predelave z vsemi podrobnostmi (Excel za tisk)", akcija: () => izvozi("xlsx"), disabled: !veljavno, zakaj: zakajNe }]} /></div>
    <FilterVrstica className="mb-3"><FilterPreklopnik label="Smer predelave" value={smer} onChange={setSmer} options={[{ value: "12", label: "1 → 2", hint: "Iz identa 1 naredi ident 2" }, { value: "21", label: "2 → 1", hint: "Iz identa 2 naredi ident 1" }]} /><FilterPolje label="Količina peči"><input type="number" min={1} max={10000} step={1} value={kolicina} aria-invalid={!veljavno} title="Število obstoječih peči za predelavo" aria-label="Količina peči za predelavo" onChange={e => setKolicina(e.target.value)} className="h-10 w-28 rounded-lg border border-ink-200 px-3 text-sm" /></FilterPolje><FilterPolje label="Delovni nalog"><input type="text" maxLength={40} placeholder="Št. naloga ali kratek opis" value={nalog} title="Številka delovnega naloga iz administrativnega sistema ali kratek tekst - izpiše se na PDF in Excel" aria-label="Delovni nalog" onChange={e => setNalog(e.target.value)} className="h-10 w-56 rounded-lg border border-ink-200 px-3 text-sm" /></FilterPolje><div className="w-64 max-w-full"><MultiSelect prazno="Brez izključitev" label="Ne uporabi ponovno" options={[...moznosti.keys()].sort()} value={izkljuci} onChange={setIzkljuci} oznaka={s => `${s} · ${moznosti.get(s)}`} hint="Izključi poškodovane ali neodstranljive skupne komponente" info={<><p>Komponent, ki so v obeh kosovnicah, v tabeli potreb ni - načrt predpostavi, da jih iz obstoječe peči odstraniš in vgradiš v novo.</p><p className="mt-1">Komponenta, ki jo izbereš tukaj, se v tabeli potreb pojavi kot potreba: prevzem iz skladišča ali manjka. Pojavi se tudi sestav, v katerem je, ker ga brez nje ni več mogoče prenesti v celoti. V tabeli Odmontiraj in vrni je označena kot Izključeno (ne vračaj v skladišče).</p><p className="mt-1">Izberi dele, ki se pri razstavljanju uničijo ali jih ni mogoče odstraniti.</p></>} /></div><FilterCheckbox label="Polizdelke 096/097 naroči cele" checked={polizdelkiCeli} onChange={setPolizdelkiCeli} hint="Ohrani zvarjence in obdelane dele kot celote" info={<><p>Ne naroča ničesar - spremeni, kako so v tabelah spodaj prikazani obdelani deli (096) in zvarjenci (097).</p><p className="mt-1"><b>Vklopljeno:</b> polizdelek se ponovno uporabi samo, če je v obeh pečeh enak. Če ni, je potreba: iz skladišča, če je na zalogi, sicer proizvodni nalog z materialom pod njim.</p><p className="mt-1"><b>Izklopljeno:</b> deli, ki so tudi v starem polizdelku, izginejo iz tabele (vzameš jih iz starega), ostali so potreba.</p><p className="mt-1">Primer: zvarjenec se v novi peči razlikuje samo za eno cev. Vklopljeno: PN za cel zvarjenec. Izklopljeno: v tabeli ostane samo drugačna cev.</p><p className="mt-1">Barvani kosi (097 »- barvanje«) so vedno celota - barvanega kosa ne moreš uporabiti kot nebarvanega in ga ne prebarvamo.</p></>} /></FilterVrstica>
    {opozorila.map(o => <WarningText key={o} className="mb-2">{o}</WarningText>)}
    <WarningText>Prva različica predpostavlja, da se skupni deli lahko ponovno uporabijo. Po potrebi jih izključi. Ukrep je določen po klasifikaciji: do 095 in 098 skladišče (naroči, če manjka), 096/097/099 proizvodnja, če niso na zalogi. Za vnos v administrativni sistem uporabi Excelov list »Za izpis«.</WarningText>
    {!veljavno ? <p className="py-3 text-sm text-nok-600">Vnesi celo število od 1 do 10000.</p> : <>
      <p className="my-2 text-xs text-ink-500">{rezultat?.uporabljeno.length} povezav ponovne uporabe · {vrstice.length} vrstic potreb · {barvanje.length} kosov za barvanje · {vrni.length} vrstic za vračilo · zaloga se porablja samo enkrat za celotno količino.</p>
      <Podrazdelek st={1} naslov="Potrebujem" desno={<>{ponastavi(brez.size, () => spremeni(b => b.clear()))}{stevec(nIzlocenih ? `${vrstice.length - nIzlocenih} od ${vrstice.length} vrstic` : `${vrstice.length} vrstic`)}</>} className="mt-4">
      {vrstice.length ? <>
        <p className="-mt-1 text-xs text-ink-500">Odkljukaj, česar ne potrebuješ (velja tudi za vse pod vrstico). Dvojni klik na vrstico = samo ta v svojem sestavu. Istovrsten del v »Odmontiraj in vrni« potem ostane v izdelku.</p>
        <TabelaOkvir><table className={tabela}><thead className="fp-thead"><tr><th className="w-6" title="Potrebujem" />{([["sifra", "Šifra"], ["naziv", "Naziv / hierarhija"], ["potreba", "Potrebujem"], ["zaloga", "Razpoložljiva"], ["prevzem", "Iz zaloge"], ["preostalo", "Preostalo"], ["ukrep", "Ukrep"], ["opomba", "Navodilo"]] as const).map(([k, label]) => <SortTh key={k} sort={sort} kljuc={k} desno={["potreba", "zaloga", "prevzem", "preostalo"].includes(k)}>{label}</SortTh>)}</tr></thead><tbody>{vrstice.map(r => {
          const iz = izloceno.has(r.id);
          return <tr key={r.id} onDoubleClick={e => { if (!naKontroli(e)) samoTaPotreba(r.id); }} onMouseDown={brezOznacevanja} className={`${iz ? "text-ink-400" : ""} ${r.sestav && !iz ? "bg-ink-100 font-semibold" : "hover:bg-ink-50"}`}><td className="text-center"><input type="checkbox" className={kljukica} checked={!iz} onChange={() => preklopiPotrebo(r.id)} title={iz ? "Ne potrebujem - klikni za vključitev" : "Potrebujem - klikni, če ne potrebuješ"} aria-label={`Potrebujem ${r.sifra}`} /></td><td>{sifra(r.sifra)}</td>{naziv(r, iz)}<td className="text-right tabular-nums">{formatNum(r.potreba)}</td><td className="text-right tabular-nums">{r.zaloga ? formatNum(r.zaloga.razpolozljiva) : "Ni podatka"}</td><td className="text-right text-ok-600 tabular-nums">{formatNum(r.prevzem)}</td><td className="text-right tabular-nums">{formatNum(r.sestavi + r.manjka)}</td><td><span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${iz ? "bg-ink-50 text-ink-400" : UKREP_BARVA[r.ukrep]}`}>{iz ? "Ne potrebujem" : UKREP_OZNAKA[r.ukrep]}</span></td><td className="min-w-56">{r.opomba}</td></tr>;
        })}</tbody></table></TabelaOkvir></>
        : <p className="py-4 text-center text-sm text-ink-500">Za predelavo ni dodatnih materialnih potreb.</p>}
      </Podrazdelek>
      {!!barvanje.length && <Podrazdelek st={2} naslov="Pošlji na barvanje" desno={stevec(`${barvanje.length} kosov`)} className="mt-4">
        <TabelaOkvir><table className={tabela}><thead className="fp-thead"><tr>{([["sifra", "Barvan kos"], ["naziv", "Naziv"], ["izvor", "Pošlji obstoječi kos"], ["kolicina", "Količina"], ["vrsta", "Vrsta"]] as const).map(([k, label]) => <SortTh key={k} sort={sortB} kljuc={k} desno={k === "kolicina"}>{label}</SortTh>)}</tr></thead><tbody>{barvanje.map(r => <tr key={r.ciljPot + r.virPot} className="hover:bg-ink-50"><td>{sifra(r.sifra)}</td><td title={r.ciljPot} className="min-w-64">{r.naziv}</td><td title={r.virPot}>{r.izvor === "nov" ? r.osnovaNaziv : <>{sifra(r.izvor)}<span className="ml-1 text-ink-500">{r.osnovaNaziv}</span></>}</td><td className="text-right tabular-nums">{formatNum(r.kolicina)}</td><td>{r.vrsta === "kos" ? "Barvanje nebarvanega kosa" : "Barvanje celega izdelka"}</td></tr>)}</tbody></table></TabelaOkvir>
      </Podrazdelek>}
      <Podrazdelek st={barvanje.length ? 3 : 2} naslov="Odmontiraj in vrni" desno={<>{ponastavi(rocno.size + razstavi.size, () => spremeni((_, r, z) => { r.clear(); z.clear(); }))}{stevec(nVrni < zaVracilo.length ? `${nVrni} od ${zaVracilo.length} za vračilo` : `${zaVracilo.length} za vračilo`)}</>} className="mt-4">
      {vrni.length ? <>
        <p className="-mt-1 text-xs text-ink-500">Odkljukano ostane v izdelku in se ne vrača. Dvojni klik na vrstico = vrni samo ta del iz svojega sestava. Cel sestav vrneš kot en ident ali »Po delih« (vsak del posebej).</p>
        <TabelaOkvir><table className={tabela}><thead className="fp-thead"><tr><th className="w-6" title="Vrni" />{([["sifra", "Šifra"], ["naziv", "Naziv / hierarhija"], ["kolicina", "Količina"], ["vrsta", "Vrsta"], ["opomba", "Ukrep"]] as const).map(([k, label]) => <SortTh key={k} sort={sortV} kljuc={k} desno={k === "kolicina"}>{label}</SortTh>)}</tr></thead><tbody>{vrni.map(r => {
          const os = ostane.has(r.id), nam = namesto.get(r.id), vs = r.vSestavu && !os;
          return <tr key={r.id} onDoubleClick={e => { if (!naKontroli(e) && !r.vSestavu) samoTaVrni(r.id); }} onMouseDown={brezOznacevanja} className={`${os ? "text-ink-400" : vs ? "text-ink-500" : ""} ${(r.sestav || r.celota) && !os ? "bg-ink-100 font-semibold" : "hover:bg-ink-50"}`}><td className="text-center">{!r.vSestavu && <input type="checkbox" className={kljukica} checked={!os} onChange={() => preklopiVrni(r.id)} title={os ? "Ostane v izdelku - klikni, če ga vračaš" : "Vrni - klikni, če ostane v izdelku"} aria-label={`Vrni ${r.sifra}`} />}</td><td>{sifra(r.sifra)}</td>{naziv(r, os)}<td className="text-right tabular-nums">{r.sestav ? "—" : formatNum(r.kolicina)}</td><td className={os || vs ? "" : r.vrsta === "vrni" ? "" : r.vrsta === "izkljuceno" ? "text-nok-600" : "text-warn-700"}>{os ? "Ostane" : r.celota ? <NacinVracila poDelih={r.sestav} onChange={v => nacin(r.id, v)} /> : vs ? "V sestavu" : r.sestav ? "Sestav" : VRSTA_VRNI[r.vrsta]}</td><td className="min-w-56">{os ? nam ? `Ostane v izdelku (namesto ${nam})` : "Ostane v izdelku" : r.opomba}</td></tr>;
        })}</tbody></table></TabelaOkvir></>
        : <p className="py-4 text-center text-sm text-ink-500">Iz obstoječega izdelka ni treba nič odmontirati - vsi deli se uporabijo.</p>}
      </Podrazdelek>
      <Podrazdelek st={barvanje.length ? 4 : 3} naslov="Komentar" desno={stevec("na PDF vedno zadnji razdelek")} className="mt-4">
        <textarea value={komentar} onChange={e => setKomentar(e.target.value)} rows={3} maxLength={2000} placeholder="Opombe za proizvodnjo (neobvezno). Na PDF so pod komentarjem tudi prazne črte za ročni vpis." aria-label="Komentar za PDF" className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm" />
      </Podrazdelek>
      {!!izkljuci.length && <Button variant="neutral" hint="Ponovno omogoči uporabo vseh skupnih komponent" className="mt-2" onClick={() => setIzkljuci([])}>Ponastavi izključitve</Button>}
    </>}
  </section>;
}
