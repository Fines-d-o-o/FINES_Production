"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ujemaIskanje } from "@/lib/iskanje";
import { FilterPolje } from "@/components/ui/Filtri";

export type Moznost = {
  kljuc: string;
  naslov: string;
  podnaslov?: string;
  iskanje: (string | null | undefined)[];
};

/**
 * Standardna izbira z iskanjem (ident, nalog ...): gumb z izbrano vrednostjo odpre seznam z iskalnim poljem
 * (puščice + Enter, Escape zapre). Prikaže največ 100 zadetkov.
 */
export function IzbiraIskanje({
  label,
  hint,
  placeholder,
  value,
  prikaz,
  moznosti,
  onChange,
  className = "",
}: {
  label?: string;
  hint: string;
  placeholder: string;
  value: string;
  prikaz: string;
  moznosti: Moznost[];
  onChange: (kljuc: string) => void;
  className?: string;
}) {
  const [odprt, setOdprt] = useState(false);
  const [iskanje, setIskanje] = useState("");
  const [aktivni, setAktivni] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const zadetki = useMemo(() => moznosti.filter((m) => ujemaIskanje(iskanje, m.iskanje)), [moznosti, iskanje]);
  const vidni = zadetki.slice(0, 100);
  useEffect(() => {
    if (!odprt) return;
    const zapri = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOdprt(false);
    };
    document.addEventListener("mousedown", zapri);
    return () => document.removeEventListener("mousedown", zapri);
  }, [odprt]);
  function izberi(k: string) {
    onChange(k);
    setOdprt(false);
    setIskanje("");
  }
  return (
    <div ref={ref} className={`relative min-w-0 ${className}`}>
      <FilterPolje label={label}>
        <button
          type="button"
          title={hint}
          aria-haspopup="listbox"
          aria-expanded={odprt}
          onClick={() => {
            setOdprt(!odprt);
            setAktivni(0);
          }}
          className="flex h-11 w-full items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 text-left text-base focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:h-10 sm:text-sm"
        >
          <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-ink-400"}`}>{value ? prikaz : placeholder}</span>
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </FilterPolje>
      {odprt && (
        <div
          className="absolute z-30 mt-1 w-full min-w-[min(100%,20rem)] rounded-lg border border-ink-200 bg-white p-2 shadow-lg"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOdprt(false);
              e.stopPropagation();
            }
          }}
        >
          <input
            autoFocus
            role="combobox"
            aria-label={`Išči: ${label ?? placeholder}`}
            aria-expanded={true}
            aria-controls={`${id}-seznam`}
            aria-activedescendant={vidni[aktivni] ? `${id}-${aktivni}` : undefined}
            title="Vpiši številko, šifro ali del naziva"
            value={iskanje}
            onChange={(e) => {
              setIskanje(e.target.value);
              setAktivni(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n = Math.max(0, Math.min(vidni.length - 1, aktivni + (e.key === "ArrowDown" ? 1 : -1)));
                setAktivni(n);
                document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: "nearest" });
              }
              if (e.key === "Enter" && vidni[aktivni]) {
                e.preventDefault();
                izberi(vidni[aktivni].kljuc);
              }
            }}
            placeholder="Številka, šifra ali naziv ..."
            className="mb-2 h-11 w-full rounded-lg border border-ink-200 px-3 text-base focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:h-10 sm:text-sm"
          />
          <div role="listbox" id={`${id}-seznam`} aria-label={label ?? placeholder} className="max-h-72 overflow-auto">
            {vidni.map((m, n) => (
              <button
                id={`${id}-${n}`}
                key={m.kljuc}
                role="option"
                aria-selected={m.kljuc === value}
                type="button"
                title={`Izberi ${m.naslov}`}
                onClick={() => izberi(m.kljuc)}
                className={`block w-full rounded px-2 py-2 text-left text-sm hover:bg-fines-50 ${n === aktivni ? "bg-ink-100" : ""}`}
              >
                <span className="font-semibold">{m.naslov}</span>
                {m.podnaslov && <span className="block text-xs text-ink-500">{m.podnaslov}</span>}
              </button>
            ))}
            {!vidni.length && <p className="p-2 text-sm text-ink-500">Ni zadetkov.</p>}
          </div>
          <p className="pt-2 text-xs text-ink-500">
            {zadetki.length} zadetkov
            {zadetki.length > 100 ? " · prikazanih prvih 100, zoži iskanje" : ""}
          </p>
        </div>
      )}
    </div>
  );
}
