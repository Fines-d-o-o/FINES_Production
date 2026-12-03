"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

/** Višina glave aplikacije (h-16 + 4 px oranžna črta) - pod njo se prilepi glava tabele. */
const GLAVA_APLIKACIJE = "68px";

/** Širši referenčni stolpec se ne zamrzne (na telefonu bi zakril podatke). */
const NAJVECJI_DELEZ = 0.7;

/** Indeks referenčnega stolpca: `referenca` v glavi, sicer prvi stolpec z razvrščanjem, sicer prvi. */
function referencniStolpec(tabela: HTMLTableElement): number {
  let prviSort: number | null = null;
  for (const tr of Array.from(tabela.tHead?.rows ?? [])) {
    let i = 0;
    for (const th of Array.from(tr.cells)) {
      if (th.hasAttribute("data-referenca")) return i;
      if (prviSort === null && th.hasAttribute("aria-sort")) prviSort = i;
      i += th.colSpan;
    }
  }
  return prviSort ?? 0;
}

/** Celice referenčnega stolpca označi z data-zamrznjen (slog v globals.css); celice čez več stolpcev preskoči. */
function oznaciStolpec(tabela: HTMLTableElement, drsnik: HTMLElement) {
  const stolpec = tabela.offsetWidth > drsnik.clientWidth + 1 ? referencniStolpec(tabela) : -1;
  let preveriSirino = true;
  let zamrzni = true;
  for (const tr of Array.from(tabela.rows)) {
    let i = 0;
    for (const celica of Array.from(tr.cells)) {
      const prava = i === stolpec && celica.colSpan === 1;
      if (prava && preveriSirino) {
        preveriSirino = false;
        zamrzni = celica.offsetWidth <= drsnik.clientWidth * NAJVECJI_DELEZ;
      }
      const oznaci = prava && zamrzni;
      if (celica.hasAttribute("data-zamrznjen") !== oznaci) celica.toggleAttribute("data-zamrznjen", oznaci);
      i += celica.colSpan;
    }
  }
}

/** Ko je tabela širša od drsnika, ostane referenčni stolpec ob drsenju v desno viden. */
function useZamrznjenStolpec(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let okvir = 0;
    const osvezi = () => {
      cancelAnimationFrame(okvir);
      okvir = requestAnimationFrame(() => {
        const tabela = el.querySelector("table");
        if (tabela) oznaciStolpec(tabela, el);
      });
    };
    const drsenje = () => el.toggleAttribute("data-odmik", el.scrollLeft > 0);
    const ro = new ResizeObserver(osvezi);
    ro.observe(el);
    const tabela = el.querySelector("table");
    if (tabela) ro.observe(tabela);
    // Nove vrstice (filter, razvrščanje, razpiranje)
    const mo = new MutationObserver(osvezi);
    mo.observe(el, { childList: true, subtree: true });
    el.addEventListener("scroll", drsenje, { passive: true });
    osvezi();
    return () => {
      cancelAnimationFrame(okvir);
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener("scroll", drsenje);
    };
  }, [ref]);
}

/** Drsnik za tabelo brez `TabelaOkvir` (v razprti vrstici, kartici ali oknu) - tudi tu referenčni stolpec ostane viden. */
export function TabelaDrsnik({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useZamrznjenStolpec(ref);
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}

/**
 * Standardni okvir tabele. Glava tabele (<thead className="fp-thead">) se pri drsenju strani
 * prilepi pod glavo aplikacije. Če je tabela širša od zaslona (telefon, tablica), tabela dobi
 * lastni drsnik (vodoravno in navpično), glava se prilepi na vrh okvirja, referenčni stolpec pa na levi rob.
 */
export function TabelaOkvir({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [preozko, setPreozko] = useState(false);
  const [visina, setVisina] = useState<number | null>(null);
  useZamrznjenStolpec(ref);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const preveri = () => {
      const tabela = el.querySelector("table");
      setPreozko(!!tabela && tabela.offsetWidth > el.clientWidth + 1);
    };
    const ro = new ResizeObserver(preveri);
    ro.observe(el);
    const tabela = el.querySelector("table");
    if (tabela) ro.observe(tabela);
    return () => ro.disconnect();
  }, []);

  // Široka tabela: okvir je visok toliko, da je na zaslonu cel (tudi spodnji vodoravni drsnik) -
  // od svojega vrha do vsebine pod njim (npr. lepljiva vrstica Shrani). Če nad tabelo ni dovolj
  // prostora, ostane okvir visok skoraj cel zaslon (stran se pomakne, da je okvir pod glavo aplikacije).
  useEffect(() => {
    const el = ref.current;
    if (!preozko || !el) {
      setVisina(null);
      return;
    }
    const main = el.closest("main");
    const izracunaj = () => {
      const r = el.getBoundingClientRect();
      const vrh = r.top + window.scrollY;
      // Dno vsebine strani (main se lahko raztegne višje od vsebine) + spodnji odmik main
      const dno = main ? Math.max(r.bottom, ...Array.from(main.children, (c) => c.getBoundingClientRect().bottom)) : r.bottom;
      const spodaj = dno - r.bottom + (main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 24);
      const v = Math.floor(window.innerHeight - vrh - spodaj);
      setVisina(v >= window.innerHeight * 0.5 ? v : null);
    };
    const ro = new ResizeObserver(izracunaj);
    if (main) [main, ...Array.from(main.children)].forEach((c) => ro.observe(c));
    window.addEventListener("resize", izracunaj);
    izracunaj();
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", izracunaj);
    };
  }, [preozko]);

  return (
    <div
      ref={ref}
      className={`${preozko ? "max-h-[calc(100dvh-6rem)] overflow-auto" : ""} ${className}`}
      style={{ "--fp-thead-top": preozko ? "0px" : GLAVA_APLIKACIJE, ...(preozko && visina ? { maxHeight: visina } : {}) } as CSSProperties}
    >
      {children}
    </div>
  );
}

// =====================================================================
// RAZVRŠČANJE
// =====================================================================

export type Smer = "asc" | "desc";
type Vrednost = string | number | null | undefined;

export type Razvrscanje<T, K extends string> = {
  kljuc: K | null;
  smer: Smer;
  klik: (k: K) => void;
  /** Razvrsti seznam po izbranem stolpcu (brez izbire vrne nespremenjen vrstni red). */
  razvrsti: (vrstice: T[]) => T[];
};

const prazno = (v: Vrednost) => v === null || v === undefined || v === "";
const primerjaj = (a: Vrednost, b: Vrednost) => {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "sl", { numeric: true, sensitivity: "base" });
};

/**
 * Razvrščanje tabele s klikom na glavo: 1. klik naraščajoče, 2. klik padajoče, 3. klik privzeti vrstni red.
 * Prazne vrednosti so vedno na koncu.
 */
export function useRazvrscanje<T, K extends string>(vrednosti: Record<K, (r: T) => Vrednost>): Razvrscanje<T, K> {
  const [stanje, setStanje] = useState<{ kljuc: K; smer: Smer } | null>(null);
  return {
    kljuc: stanje?.kljuc ?? null,
    smer: stanje?.smer ?? "asc",
    klik: (k) =>
      setStanje((s) => (!s || s.kljuc !== k ? { kljuc: k, smer: "asc" } : s.smer === "asc" ? { kljuc: k, smer: "desc" } : null)),
    razvrsti: (vrstice) => {
      if (!stanje) return vrstice;
      const f = vrednosti[stanje.kljuc];
      const m = stanje.smer === "asc" ? 1 : -1;
      return vrstice
        .map((r, i) => ({ r, i, v: f(r) }))
        .sort((a, b) => {
          if (prazno(a.v) || prazno(b.v)) return prazno(a.v) === prazno(b.v) ? a.i - b.i : prazno(a.v) ? 1 : -1; // prazne vedno na koncu
          return m * primerjaj(a.v, b.v) || a.i - b.i;
        })
        .map((x) => x.r);
    },
  };
}

/** Celica glave, ki na klik razvrsti tabelo po stolpcu. */
export function SortTh<T, K extends string>({
  sort,
  kljuc,
  children,
  desno,
  referenca,
  className = "",
  hint,
}: {
  sort: Razvrscanje<T, K>;
  kljuc: K;
  children: ReactNode;
  desno?: boolean;
  /** Stolpec, ki ostane viden ob drsenju v desno; privzeto prvi stolpec z razvrščanjem. */
  referenca?: boolean;
  className?: string;
  /** Hover tekst; privzeto "Razvrsti po stolpcu". */
  hint?: string;
}) {
  const aktiven = sort.kljuc === kljuc;
  const Ikona = !aktiven ? ChevronsUpDown : sort.smer === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      className={`px-2 py-2 ${desno ? "text-right" : ""} ${className}`}
      data-referenca={referenca || undefined}
      aria-sort={aktiven ? (sort.smer === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        title={hint ?? "Razvrsti po stolpcu (naraščajoče / padajoče)"}
        onClick={() => sort.klik(kljuc)}
        className={`fp-sort group inline-flex items-center gap-1 hover:text-white ${
          desno ? "flex-row-reverse" : ""
        } ${aktiven ? "text-fines-200" : ""}`}
      >
        <span>{children}</span>
        <Ikona className={`h-3.5 w-3.5 shrink-0 ${aktiven ? "" : "opacity-30 group-hover:opacity-80"}`} aria-hidden />
      </button>
    </th>
  );
}
