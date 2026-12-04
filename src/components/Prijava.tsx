"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, KeyRound, LogIn, LogOut, Mail } from "lucide-react";
import { nastaviNovoGeslo, napakaPovezave, obstajaRacun, odjava, posljiPovezavoZaGeslo, prijava } from "@/lib/auth";
import { APP_VERSION } from "@/lib/changelog";
import { PrijavaGeslo, PrijavaIdentiteta, PrijavaOkvir, PrijavaPolje } from "./PrijavaOkvir";
import { Button } from "./ui/Button";
import { ErrorText, SuccessText } from "./ui/Notice";

const APLIKACIJA = "fp";
const NAJMANJ_ZNAKOV = 8;

/**
 * Prijavljen uporabnik brez aplikacije v FinOS (ali napaka pri preverjanju): samo to okno z Izhodom - brez glave,
 * menija in strani, ne glede na dostope znotraj aplikacije.
 */
export function NiDostopaAplikacije({ email, napaka }: { email?: string; napaka?: string }) {
  const [delam, setDelam] = useState(false);
  return (
    <PrijavaOkvir
      aplikacija={APLIKACIJA}
      verzija={APP_VERSION}
      naslov={napaka ? "Dostopa ni mogoče preveriti" : "Ni dostopa do aplikacije"}
      onSubmit={async (e) => {
        e.preventDefault();
        setDelam(true);
        await odjava();
      }}
    >
      {napaka ? (
        <ErrorText>{napaka}. Osveži stran ali se odjavi.</ErrorText>
      ) : (
        <p className="text-center text-sm text-ink-600">
          Uporabnik <strong className="text-ink-800">{email}</strong> nima dostopa do aplikacije Fines - Production. Obrni se na administratorja, da ti dostop
          vklopi v FinOS.
        </p>
      )}
      <Button type="submit" hint="Odjavi se iz aplikacije" variant="primary" icon={LogOut} size="lg" disabled={delam} className="w-full">
        Izhod
      </Button>
    </PrijavaOkvir>
  );
}

/**
 * Prijavno okno v dveh korakih (standard »Prijava in dostop«): 1. e-mail → Naprej (preveri, ali račun obstaja),
 * 2. samo geslo (e-mail zgoraj z »Zamenjaj«) in »Pozabljeno geslo« za vpisani e-mail.
 */
export function Prijava() {
  const [korak, setKorak] = useState<"email" | "geslo" | "pozabljeno">("email");
  const [email, setEmail] = useState("");
  const [geslo, setGeslo] = useState("");
  // potekla / neveljavna povezava iz e-maila se pokaže takoj ob odprtju
  const [napaka, setNapaka] = useState<string | null>(() => napakaPovezave());
  const [poslano, setPoslano] = useState(false);
  const [delam, setDelam] = useState(false);

  function pojdi(nov: "email" | "geslo" | "pozabljeno") {
    setKorak(nov);
    setNapaka(null);
    setPoslano(false);
    if (nov === "email") setGeslo("");
  }

  async function potrdiEmail(e: FormEvent) {
    e.preventDefault();
    setNapaka(null);
    setDelam(true);
    const obstaja = await obstajaRacun(email);
    setDelam(false);
    if (obstaja === false) return setNapaka("Uporabnik s tem e-mailom ne obstaja. Preveri vpis ali se obrni na administratorja.");
    pojdi("geslo");
  }

  async function potrdiPrijavo(e: FormEvent) {
    e.preventDefault();
    setNapaka(null);
    setDelam(true);
    try {
      await prijava(email, geslo);
    } catch (err) {
      setNapaka((err as Error).message);
      setDelam(false);
    }
  }

  async function potrdiPozabljeno(e: FormEvent) {
    e.preventDefault();
    setNapaka(null);
    setDelam(true);
    try {
      await posljiPovezavoZaGeslo(email);
      setPoslano(true);
    } catch (err) {
      setNapaka((err as Error).message);
    } finally {
      setDelam(false);
    }
  }

  const identiteta = <PrijavaIdentiteta vrednost={email.trim()} onZamenjaj={() => pojdi("email")} />;

  if (korak === "pozabljeno")
    return (
      <PrijavaOkvir aplikacija={APLIKACIJA} verzija={APP_VERSION} naslov="Pozabljeno geslo" onSubmit={potrdiPozabljeno}>
        {identiteta}
        <p className="text-sm text-ink-600">Na ta e-mail ti bomo poslali povezavo, s katero nastaviš novo geslo.</p>
        {poslano && <SuccessText>Povezava je poslana. Preveri pošto (tudi neželeno); če e-maila ne dobiš, se obrni na administratorja.</SuccessText>}
        {napaka && <ErrorText>{napaka}</ErrorText>}
        <Button type="submit" variant="sync" hint="Pošlji e-mail s povezavo za novo geslo" icon={Mail} size="lg" disabled={delam}>
          {delam ? "Pošiljam ..." : poslano ? "Pošlji znova" : "Pošlji povezavo"}
        </Button>
        <Button type="button" variant="neutral" hint="Nazaj na vpis gesla" icon={ArrowLeft} onClick={() => pojdi("geslo")}>
          Nazaj na prijavo
        </Button>
      </PrijavaOkvir>
    );

  if (korak === "geslo")
    return (
      <PrijavaOkvir aplikacija={APLIKACIJA} verzija={APP_VERSION} naslov="Vpiši geslo" onSubmit={potrdiPrijavo}>
        {identiteta}
        <div className="fp-prijava-korak">
          <PrijavaGeslo
            oznaka="Geslo"
            autoComplete="current-password"
            autoFocus
            required
            value={geslo}
            onChange={(e) => setGeslo(e.target.value)}
            title="Vpiši geslo"
          />
        </div>
        {napaka && <ErrorText>{napaka}</ErrorText>}
        <Button type="submit" hint="Prijavi se v aplikacijo" icon={LogIn} size="lg" disabled={delam}>
          {delam ? "Prijavljam ..." : "Prijava"}
        </Button>
        <Button type="button" variant="neutral" hint="Pošlji si povezavo za novo geslo" icon={KeyRound} onClick={() => pojdi("pozabljeno")}>
          Pozabljeno geslo
        </Button>
      </PrijavaOkvir>
    );

  return (
    <PrijavaOkvir aplikacija={APLIKACIJA} verzija={APP_VERSION} naslov="Prijava" onSubmit={potrdiEmail}>
      <PrijavaPolje
        oznaka="E-mail"
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        autoFocus
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        title="Vpiši e-mail uporabnika"
      />
      {napaka && <ErrorText>{napaka}</ErrorText>}
      <Button type="submit" hint="Naprej na vpis gesla" icon={ArrowRight} size="lg" disabled={delam}>
        {delam ? "Preverjam ..." : "Naprej"}
      </Button>
    </PrijavaOkvir>
  );
}

/**
 * Okno za novo geslo - pokaže se, ko uporabnik pride s povezave iz e-maila (seja že obstaja).
 * Po shranjevanju gre uporabnik naravnost v aplikacijo; "Prekliči" ga odjavi.
 */
export function NovoGeslo({ onKoncano }: { onKoncano: () => void }) {
  const [geslo, setGeslo] = useState("");
  const [ponovi, setPonovi] = useState("");
  const [pokazi, setPokazi] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [delam, setDelam] = useState(false);

  async function potrdi(e: FormEvent) {
    e.preventDefault();
    setNapaka(null);
    if (geslo.length < NAJMANJ_ZNAKOV) return setNapaka(`Geslo mora imeti vsaj ${NAJMANJ_ZNAKOV} znakov.`);
    if (geslo !== ponovi) return setNapaka("Gesli se ne ujemata.");
    setDelam(true);
    try {
      await nastaviNovoGeslo(geslo);
      onKoncano();
    } catch (err) {
      setNapaka((err as Error).message);
      setDelam(false);
    }
  }

  async function preklici() {
    await odjava();
    onKoncano();
  }

  return (
    <PrijavaOkvir aplikacija={APLIKACIJA} verzija={APP_VERSION} naslov="Novo geslo" onSubmit={potrdi}>
      <p className="text-sm text-ink-600">Vpiši novo geslo (vsaj {NAJMANJ_ZNAKOV} znakov). Velja za vse Fines aplikacije.</p>
      <PrijavaGeslo
        oznaka="Novo geslo"
        autoComplete="new-password"
        required
        value={geslo}
        onChange={(e) => setGeslo(e.target.value)}
        title="Vpiši novo geslo"
        pokazi={pokazi}
        setPokazi={setPokazi}
      />
      <PrijavaGeslo
        oznaka="Ponovi geslo"
        autoComplete="new-password"
        required
        value={ponovi}
        onChange={(e) => setPonovi(e.target.value)}
        title="Še enkrat vpiši novo geslo"
        pokazi={pokazi}
        setPokazi={setPokazi}
      />
      {napaka && <ErrorText>{napaka}</ErrorText>}
      <Button type="submit" variant="success" hint="Shrani novo geslo in nadaljuj" icon={KeyRound} size="lg" disabled={delam}>
        {delam ? "Shranjujem ..." : "Shrani geslo"}
      </Button>
      <Button type="button" variant="neutral" hint="Prekliči in se vrni na prijavo" icon={ArrowLeft} onClick={preklici} disabled={delam}>
        Prekliči
      </Button>
    </PrijavaOkvir>
  );
}
