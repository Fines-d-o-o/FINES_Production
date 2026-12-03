// Delno iskanje besedila (standard): vnos se razdeli na besede, zadetek mora vsebovati vse besede
// v poljubnem vrstnem redu in kjerkoli, brez razlikovanja velikih črk in šumnikov ("pec" najde "Peč").

const normaliziraj = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** true, če vrednosti (skupaj) vsebujejo vse besede iskanja; prazno iskanje = vse ustreza. */
export function ujemaIskanje(iskanje: string, vrednosti: (string | number | null | undefined)[]): boolean {
  const besede = normaliziraj(iskanje).split(/\s+/).filter(Boolean);
  if (!besede.length) return true;
  const besedilo = normaliziraj(vrednosti.filter((v) => v !== null && v !== undefined).join(" "));
  return besede.every((b) => besedilo.includes(b));
}

// ---------------------------------------------------------------------
// Eno polje "Šifra ali naziv": skoraj vse šifre imajo isti začetek (060-10...), zato kratko število
// (1-3 mesta, npr. "10" iz M6x10) v šifri velja samo na začetku ali koncu; daljše kjerkoli.
// ---------------------------------------------------------------------

export type Obseg = [od: number, do_: number];

/** Kje v šifri je beseda (null = je ni). Šifra se lahko vpiše tudi brez vezaja (06010175). */
function obsegVSifri(beseda: string, sifra: string): Obseg | null {
  if (/^\d{1,3}$/.test(beseda)) {
    if (sifra.startsWith(beseda)) return [0, beseda.length];
    return sifra.endsWith(beseda) ? [sifra.length - beseda.length, sifra.length] : null;
  }
  const i = sifra.indexOf(beseda);
  if (i >= 0) return [i, i + beseda.length];
  if (/^\d+$/.test(beseda) && sifra.replace(/-/g, "").startsWith(beseda)) {
    let stevk = 0;
    for (let k = 0; k < sifra.length; k++) {
      if (sifra[k] !== "-") stevk++;
      if (stevk === beseda.length) return [0, k + 1];
    }
  }
  return null;
}

/** Obsegi zadetkov v šifri in nazivu (za označevanje) ali null, če katera od besed ne ustreza. Prazno iskanje = brez oznak. */
export function poisciSifraNaziv(iskanje: string, sifra: string | null, naziv: string): { sifra: Obseg[]; naziv: Obseg[] } | null {
  const rezultat = { sifra: [] as Obseg[], naziv: [] as Obseg[] };
  const s = normaliziraj(sifra ?? "");
  const n = normaliziraj(naziv);
  for (const b of normaliziraj(iskanje).split(/\s+/).filter(Boolean)) {
    const vSifri = obsegVSifri(b, s);
    const i = n.indexOf(b);
    if (!vSifri && i < 0) return null;
    if (vSifri) rezultat.sifra.push(vSifri);
    if (i >= 0) rezultat.naziv.push([i, i + b.length]);
  }
  // Normalizacija je spremenila dolžino (redki znaki): mesta ne bi bila točna, zato brez oznak
  if (n.length !== naziv.length) rezultat.naziv = [];
  if (s.length !== (sifra ?? "").length) rezultat.sifra = [];
  return rezultat;
}

// ---------------------------------------------------------------------
// Iskanje izdelkov in kosovnic, kjer je število v nazivu velikost / model (HTB-5 ni HTB-10):
// samostojno kratko število (1-3 mesta) se ujema s CELIM številom v nazivu (vodilne ničle ne štejejo:
// "5" najde "HTB-5" in "OC-B-05HTB", ne pa "OC-B-10-HTB" ali "M15") ali z začetkom šifre ("100", "099");
// daljše število kjerkoli v šifri ali RISP šifri; ostale besede kot ujemaIskanje (delno, brez šumnikov).
// ---------------------------------------------------------------------

export function ujemaIzdelek(iskanje: string, sifra: string | null, naziv: string | null, risp?: string | null): boolean {
  const besede = normaliziraj(iskanje).split(/\s+/).filter(Boolean);
  if (!besede.length) return true;
  const n = normaliziraj(naziv ?? "");
  const s = normaliziraj(sifra ?? "");
  const stevila = new Set((n.match(/\d+/g) ?? []).map((x) => String(Number(x))));
  return besede.every((b) => {
    if (/^\d{1,3}$/.test(b)) return stevila.has(String(Number(b))) || s.startsWith(b);
    return n.includes(b) || obsegVSifri(b, s) !== null || (!!risp && /^\d{4,}$/.test(b) && risp.includes(b));
  });
}
