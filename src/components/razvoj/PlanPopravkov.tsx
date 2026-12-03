"use client";

// Analiza kosovnic → Plan popravkov: kosovnice z ugotovitvami v nalogih na delovnem planu, po roku.

import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import { formatNum } from "@/lib/stevila";
import { addDays, formatShort, mondayOf, toIso, type IsoDate } from "@/lib/dates";
import type { Baza } from "@/lib/razvojKosovnice";
import { RESNOST, type Resnost, type Ugotovitev } from "@/lib/razvojAnaliza";
import { naloziNalogePlana, planPopravkov, rokNaloga, type NalogPlana, type PostavkaPopravka } from "@/lib/razvojPlan";
import { FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { Button } from "@/components/ui/Button";
import { FilterKartica, type KarticaBarva } from "@/components/ui/FilterKartica";
import { Izvoz } from "@/components/ui/Izvoz";
import { ErrorText } from "@/components/ui/Notice";
import { SortTh, TabelaOkvir, useRazvrscanje } from "@/components/ui/Tabela";
import { PovzetekUgotovitev, TABELA, prenesiExcel } from "./skupno";
import { OznakaOgleda, useVrsticaOgleda } from "./ogled";

type Obdobje = "zamuja" | "teden" | "naslednji" | "kasneje" | "brez";
const OBDOBJA: Record<Obdobje, { naslov: string; hint: string; barva: KarticaBarva }> = {
  zamuja: { naslov: "Že v delu", hint: "Nalog je na planu že začel - kosovnica bi morala biti urejena", barva: { trak: "bg-nok-500", aktivna: "border-nok-500 bg-nok-50", ikona: "text-nok-500" } },
  teden: { naslov: "Ta teden", hint: "Začetek na planu ta teden", barva: { trak: "bg-warn-500", aktivna: "border-warn-500 bg-warn-50", ikona: "text-warn-500" } },
  naslednji: { naslov: "Naslednji teden", hint: "Začetek na planu naslednji teden", barva: { trak: "bg-sync-500", aktivna: "border-sync-500 bg-sync-50", ikona: "text-sync-500" } },
  kasneje: { naslov: "Kasneje", hint: "Začetek na planu čez več kot dva tedna", barva: { trak: "bg-fines-500", aktivna: "border-fines-500 bg-fines-50", ikona: "text-fines-500" } },
  brez: { naslov: "Še ni na planu", hint: "Nalog še ni na delovnem planu - rok je rok izdelave", barva: { trak: "bg-ink-300", aktivna: "border-ink-400 bg-ink-50", ikona: "text-ink-500" } },
};

const PRIVZETA_OBDOBJA: Obdobje[] = ["zamuja", "teden", "naslednji", "kasneje"];

function obdobje(p: PostavkaPopravka, danes: IsoDate): Obdobje {
  if (!p.naPlanu) return "brez";
  const rok = p.rok ?? "9999";
  const pon = mondayOf(danes);
  if (rok < danes) return "zamuja";
  if (rok < addDays(pon, 7)) return "teden";
  if (rok < addDays(pon, 14)) return "naslednji";
  return "kasneje";
}

const stej = (u: Ugotovitev[], r: Resnost) => u.filter((x) => x.resnost === r).length;
const datum = (d: IsoDate | null) => (d ? formatShort(d) : "—");

type Razvrstitev = "kosovnice" | "krovni";

export function PlanPopravkov({ baza, poKosovnici, zSestavi, odpri }: { baza: Baza; poKosovnici: Map<string, Ugotovitev[]>; zSestavi: boolean; odpri: (s: string) => void }) {
  const [nalogi, setNalogi] = useState<NalogPlana[] | null>(null);
  const [napaka, setNapaka] = useState<string | null>(null);
  // Kartice so privzeto vklopljene (prikazano), klik skrije; naloge, ki še niso na planu, so privzeto skrite
  const [obdobja, setObdobja] = useState<Obdobje[]>(PRIVZETA_OBDOBJA);
  const [razvrstitev, setRazvrstitev] = useState<Razvrstitev>("kosovnice");
  const danes = toIso(new Date());

  useEffect(() => {
    naloziNalogePlana()
      .then((r) => setNalogi(r.nalogi))
      .catch((e) => setNapaka(`Plan ni dosegljiv: ${e instanceof Error ? e.message : String(e)}. Potreben je dostop do Delovnega plana.`));
  }, []);

  const vse = useMemo(() => (nalogi ? planPopravkov(baza, nalogi, poKosovnici, zSestavi) : []), [baza, nalogi, poKosovnici, zSestavi]);
  const poObdobju = useMemo(() => vse.map((p) => ({ p, o: obdobje(p, danes) })), [vse, danes]);
  const vidne = poObdobju.filter(({ o }) => obdobja.includes(o));

  if (napaka) return <ErrorText>{napaka}</ErrorText>;
  if (!nalogi)
    return (
      <div className="flex items-center gap-3 p-4 text-sm text-ink-600">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-sync-500 border-t-transparent" aria-hidden /> Nalagam naloge in delovni plan ...
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-600">
        Kosovnice z ugotovitvami v nalogih, ki so na delovnem planu (proizvodnja, montaža, elektro montaža, testiranje). <b>Rok</b> je prvi začetek naloga na planu v katerem koli
        oddelku - do takrat mora biti kosovnica urejena. Seznam upošteva izbrana pravila in resnosti, ne pa iskanja.
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {(Object.keys(OBDOBJA) as Obdobje[]).map((o) => {
          const l = poObdobju.filter((x) => x.o === o);
          const aktivna = obdobja.includes(o);
          return (
            <FilterKartica
              key={o}
              aktivna={aktivna}
              onClick={() => setObdobja(aktivna ? obdobja.filter((x) => x !== o) : [...obdobja, o])}
              hint={`${aktivna ? "Skrij" : "Prikaži"}: ${OBDOBJA[o].hint.toLowerCase()}`}
              barva={OBDOBJA[o].barva}
              naslov={OBDOBJA[o].naslov}
              podnaslov={`${formatNum(l.length)} kosovnic · ${formatNum(l.reduce((n, x) => n + stej(x.p.ugotovitve, "napaka"), 0))} napak`}
            />
          );
        })}
      </div>
      <FilterVrstica>
        <FilterPreklopnik
          label="Razvrsti"
          value={razvrstitev}
          onChange={setRazvrstitev}
          options={[
            { value: "kosovnice", label: "Po kosovnicah", hint: "Ena vrstica na kosovnico, ki jo je treba popraviti" },
            { value: "krovni", label: "Po krovnih nalogih", hint: "Krovni nalogi na planu in kosovnice z ugotovitvami v njih" },
          ]}
        />
        <FilterPolje label="Prikaz">
          <Button
            variant="neutral"
            icon={RotateCcw}
            hint="Ponastavi filtre plana popravkov"
            disabled={razvrstitev === "kosovnice" && obdobja.length === PRIVZETA_OBDOBJA.length && PRIVZETA_OBDOBJA.every((o) => obdobja.includes(o))}
            onClick={() => {
              setObdobja(PRIVZETA_OBDOBJA);
              setRazvrstitev("kosovnice");
            }}
          >
            Ponastavi filtre
          </Button>
        </FilterPolje>
        <div className="ml-auto self-end">
          <Izvoz
            spomin="razvoj-plan-popravkov"
            formati={[{ koda: "xlsx", label: "Excel (.xlsx)", hint: "Prenesi plan popravkov v Excel", akcija: () => izvozi(baza, vidne.map((x) => x.p), danes) }]}
          />
        </div>
      </FilterVrstica>
      {razvrstitev === "kosovnice" ? (
        <TabelaPopravkov baza={baza} vrstice={vidne} odpri={odpri} />
      ) : (
        <TabelaKrovnih baza={baza} vrstice={vidne.map((x) => x.p)} odpri={odpri} />
      )}
    </div>
  );
}

type VrsticaP = { p: PostavkaPopravka; o: Obdobje };

function TabelaPopravkov({ baza, vrstice, odpri }: { baza: Baza; vrstice: VrsticaP[]; odpri: (s: string) => void }) {
  const vrsticaOgleda = useVrsticaOgleda();
  const sort = useRazvrscanje<VrsticaP, "rok" | "oddelek" | "krovni" | "kos" | "naziv" | "nap" | "opo" | "nal">({
    rok: (r) => r.p.rok,
    oddelek: (r) => r.p.prvi.oddelek,
    krovni: (r) => r.p.prvi.krovni,
    kos: (r) => r.p.kosovnica,
    naziv: (r) => baza.kosovnice.get(r.p.kosovnica)?.naziv,
    nap: (r) => stej(r.p.ugotovitve, "napaka"),
    opo: (r) => stej(r.p.ugotovitve, "opozorilo"),
    nal: (r) => r.p.nalogi.length,
  });
  return (
    <TabelaOkvir>
      <table className={TABELA}>
        <thead className="fp-thead">
          <tr>
            <SortTh sort={sort} kljuc="rok" hint="Do kdaj mora biti kosovnica urejena (prvi začetek na planu)">Rok</SortTh>
            <SortTh sort={sort} kljuc="oddelek">Kje prvič</SortTh>
            <SortTh sort={sort} kljuc="krovni">Krovni · nalog</SortTh>
            <SortTh sort={sort} kljuc="kos">Kosovnica</SortTh>
            <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
            <SortTh sort={sort} kljuc="nap" desno>Napake</SortTh>
            <SortTh sort={sort} kljuc="opo" desno>Opozorila</SortTh>
            <SortTh sort={sort} kljuc="nal" desno hint="V koliko nalogih je kosovnica">Nalogov</SortTh>
          </tr>
        </thead>
        <tbody>
          {sort.razvrsti(vrstice).map(({ p, o }) => (
            <tr
              key={p.kosovnica}
              className={`cursor-pointer align-top ${vrsticaOgleda(p.kosovnica).razred}`}
              {...vrsticaOgleda(p.kosovnica).atributi}
              onClick={() => odpri(p.kosovnica)}
              title="Odpri kosovnico in njene ugotovitve"
            >
              <td className="whitespace-nowrap">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${OBDOBJA[o].barva.trak}`} title={OBDOBJA[o].naslov} /> <b>{datum(p.rok)}</b>
              </td>
              <td className="text-xs whitespace-nowrap">{p.prvi.oddelek ?? "ni na planu"}</td>
              <td className="text-xs whitespace-nowrap" title={`${p.prvi.artikel} ${p.prvi.naziv ?? ""}${p.prvi.narocnik ? ` · ${p.prvi.narocnik}` : ""}`}>
                <span className="font-mono">{p.prvi.krovni}</span> · {p.prvi.st}
                <span className="block text-ink-500">{p.prvi.naziv}</span>
              </td>
              <td className="font-mono text-xs whitespace-nowrap">
                <OznakaOgleda sifra={p.kosovnica} />
                {p.kosovnica}
              </td>
              <td className="min-w-56">
                {baza.kosovnice.get(p.kosovnica)?.naziv}
                {p.kosovnica !== p.prvi.artikel && <span className="block text-xs text-ink-500">sestav v {p.prvi.artikel}</span>}
              </td>
              <td className="text-right tabular-nums font-bold text-nok-600">{stej(p.ugotovitve, "napaka") || ""}</td>
              <td className="text-right tabular-nums font-bold text-warn-700">{stej(p.ugotovitve, "opozorilo") || ""}</td>
              <td className="text-right tabular-nums" title={p.nalogi.map((n) => `${n.st} (${datum(rokNaloga(n))})`).join(", ")}>
                {p.nalogi.length}
              </td>
            </tr>
          ))}
          {!vrstice.length && (
            <tr>
              <td colSpan={8} className="p-4 text-center text-ink-500">
                Ni kosovnic z ugotovitvami v nalogih na planu za izbrane filtre.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </TabelaOkvir>
  );
}

type VrsticaKrovni = { krovni: string; rok: IsoDate | null; oddelek: string | null; naziv: string; postavke: PostavkaPopravka[]; napake: number };

function TabelaKrovnih({ baza, vrstice, odpri }: { baza: Baza; vrstice: PostavkaPopravka[]; odpri: (s: string) => void }) {
  const vrsticaOgleda = useVrsticaOgleda();
  const [odprti, setOdprti] = useState<Set<string>>(new Set());
  const krovni = useMemo<VrsticaKrovni[]>(() => {
    const m = new Map<string, VrsticaKrovni>();
    for (const p of vrstice)
      for (const n of p.nalogi) {
        const e = m.get(n.krovni) ?? { krovni: n.krovni, rok: rokNaloga(n), oddelek: n.oddelek, naziv: n.naziv ?? "", postavke: [], napake: 0 };
        if ((rokNaloga(n) ?? "9999") < (e.rok ?? "9999")) Object.assign(e, { rok: rokNaloga(n), oddelek: n.oddelek });
        if (!e.postavke.includes(p)) {
          e.postavke.push(p);
          e.napake += stej(p.ugotovitve, "napaka");
        }
        m.set(n.krovni, e);
      }
    return [...m.values()].sort((a, b) => (a.rok ?? "9999").localeCompare(b.rok ?? "9999"));
  }, [vrstice]);
  const sort = useRazvrscanje<VrsticaKrovni, "rok" | "krovni" | "oddelek" | "kos" | "nap">({ rok: (r) => r.rok, krovni: (r) => r.krovni, oddelek: (r) => r.oddelek, kos: (r) => r.postavke.length, nap: (r) => r.napake });
  return (
    <TabelaOkvir>
      <table className={TABELA}>
        <thead className="fp-thead">
          <tr>
            <SortTh sort={sort} kljuc="rok">Rok</SortTh>
            <SortTh sort={sort} kljuc="krovni">Krovni nalog</SortTh>
            <SortTh sort={sort} kljuc="oddelek">Kje prvič</SortTh>
            <SortTh sort={sort} kljuc="kos" desno hint="Kosovnice z ugotovitvami v tem krovnem">Kosovnic</SortTh>
            <SortTh sort={sort} kljuc="nap" desno>Napake</SortTh>
          </tr>
        </thead>
        <tbody>
          {sort.razvrsti(krovni).map((k) => {
            const odprt = odprti.has(k.krovni);
            return (
              <Fragment key={k.krovni}>
                <tr
                  className="cursor-pointer"
                  title={odprt ? "Skrij kosovnice" : "Pokaži kosovnice z ugotovitvami"}
                  onClick={() => setOdprti((s) => { const n = new Set(s); if (n.has(k.krovni)) n.delete(k.krovni); else n.add(k.krovni); return n; })}
                >
                  <td className="whitespace-nowrap font-bold">
                    {odprt ? <ChevronDown className="mr-1 inline h-4 w-4" /> : <ChevronRight className="mr-1 inline h-4 w-4" />}
                    {datum(k.rok)}
                  </td>
                  <td>
                    <span className="font-mono text-xs">{k.krovni}</span> <span className="text-ink-600">{k.naziv}</span>
                  </td>
                  <td className="text-xs">{k.oddelek ?? "ni na planu"}</td>
                  <td className="text-right tabular-nums">{k.postavke.length}</td>
                  <td className="text-right tabular-nums font-bold text-nok-600">{k.napake || ""}</td>
                </tr>
                {odprt &&
                  k.postavke.map((p) => (
                    <tr
                      key={`${k.krovni}>${p.kosovnica}`}
                      className={`cursor-pointer bg-ink-50/60 ${vrsticaOgleda(p.kosovnica).razred}`}
                      {...vrsticaOgleda(p.kosovnica).atributi}
                      onClick={() => odpri(p.kosovnica)}
                      title="Odpri kosovnico"
                    >
                      <td />
                      <td colSpan={2} className="pl-6">
                        <span className="font-mono text-xs">
                          ↳ <OznakaOgleda sifra={p.kosovnica} />
                          {p.kosovnica}
                        </span> {baza.kosovnice.get(p.kosovnica)?.naziv}
                      </td>
                      <td colSpan={2} className="text-right">
                        <PovzetekUgotovitev ugotovitve={p.ugotovitve} />
                      </td>
                    </tr>
                  ))}
              </Fragment>
            );
          })}
          {!krovni.length && (
            <tr>
              <td colSpan={5} className="p-4 text-center text-ink-500">
                Ni krovnih nalogov s kosovnicami z ugotovitvami.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </TabelaOkvir>
  );
}

function izvozi(baza: Baza, vrstice: PostavkaPopravka[], danes: IsoDate) {
  return prenesiExcel(
    [
      {
        ime: "Plan popravkov",
        vrstice: [
          ["Rok", "Kje prvič", "Krovni", "Nalog", "Artikel naloga", "Kosovnica", "Naziv kosovnice", "Napake", "Opozorila", "Namigi", "Vsi nalogi", "Ugotovitve"],
          ...vrstice.map((p) => [
            p.rok ?? "",
            p.prvi.oddelek ?? "ni na planu",
            p.prvi.krovni,
            p.prvi.st,
            `${p.prvi.artikel} ${p.prvi.naziv ?? ""}`,
            p.kosovnica,
            baza.kosovnice.get(p.kosovnica)?.naziv ?? "",
            stej(p.ugotovitve, "napaka"),
            stej(p.ugotovitve, "opozorilo"),
            stej(p.ugotovitve, "namig"),
            p.nalogi.map((n) => `${n.st} (${rokNaloga(n) ?? ""})`).join(", "),
            p.ugotovitve.map((u) => `${RESNOST[u.resnost].naslov}: ${u.komponenta ?? ""} ${u.opis}`).join(" | "),
          ]),
        ],
        sirine: [11, 16, 9, 9, 40, 16, 50, 8, 9, 8, 40, 100],
      },
    ],
    `Plan popravkov kosovnic ${danes}`,
  );
}
