"use client";

// Esc zapre samo ZGORNJO plast (okno, cel zaslon, odprt meni). Vsaka odprta plast se ob odprtju doda na sklad;
// prej je vsako okno poslušalo Esc samo zase in Esc v oknu nad oknom je zaprl obe.

import { useEffect, useRef } from "react";

const sklad: symbol[] = [];
let poslusa = false;
const akcije = new Map<symbol, () => void>();

function obTipki(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const vrh = sklad[sklad.length - 1];
  const a = vrh && akcije.get(vrh);
  if (!a) return;
  e.preventDefault();
  a();
}

/** Ko je `aktiven`, Esc pokliče `zapri` - samo če je ta plast zgornja odprta plast. */
export function useEsc(aktiven: boolean, zapri: () => void) {
  const ref = useRef(zapri);
  useEffect(() => {
    ref.current = zapri;
  });
  useEffect(() => {
    if (!aktiven) return;
    const id = Symbol("plast");
    sklad.push(id);
    akcije.set(id, () => ref.current());
    if (!poslusa) {
      window.addEventListener("keydown", obTipki);
      poslusa = true;
    }
    return () => {
      const i = sklad.lastIndexOf(id);
      if (i >= 0) sklad.splice(i, 1);
      akcije.delete(id);
    };
  }, [aktiven]);
}
