"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, LogOut, Mail } from "lucide-react";
import { nastaviNovoGeslo, napakaPovezave, odjava, posljiPovezavoZaGeslo, prijava } from "@/lib/auth";
import { Button } from "./ui/Button";
import { ErrorText, SuccessText } from "./ui/Notice";

const POLJE =
  "h-10 w-full rounded-lg border border-ink-200 px-3 text-sm focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100";

const NAJMANJ_ZNAKOV = 8;

/** Okvir prijavnih oken: logo, naslov, ime aplikacije. */
function Okvir({ naslov, onSubmit, children }: { naslov: string; onSubmit: (e: FormEvent) => void; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center border-t-4 border-fines-500 bg-ink-50 px-4">
      <form onSubmit={onSubmit} className="fp-card flex w-full max-w-sm flex-col gap-4 p-6">
        <Image src="/fines-logo.png" alt="FINES d.o.o. logotip" width={136} height={36} priority className="self-center" />
        <div className="text-center">
          <h1 className="text-xl font-bold text-ink-900">{naslov}</h1>
          <p className="text-sm text-ink-500">Fines - Production</p>
        </div>
        {children}
      </form>
    </div>
  );
}

function PoljeEmail({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">
      E-mail
      <input
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        title="Vpiši e-mail uporabnika"
        className={POLJE}
      />
    </label>
  );
}

function PoljeGeslo(props: {
  oznaka: string;
  hint: string;
  geslo: string;
  setGeslo: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  pokazi: boolean;
  setPokazi: (v: boolean) => void;
}) {
  const { oznaka, hint, geslo, setGeslo, autoComplete, pokazi, setPokazi } = props;
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">
      {oznaka}
      <div className="relative">
        <input
          type={pokazi ? "text" : "password"}
          autoComplete={autoComplete}
          required
          value={geslo}
          onChange={(e) => setGeslo(e.target.value)}
          title={hint}
          className={`${POLJE} pr-10`}
        />
        <button
          type="button"
          title={pokazi ? "Skrij geslo" : "Pokaži geslo"}
          aria-label={pokazi ? "Skrij geslo" : "Pokaži geslo"}
          onClick={() => setPokazi(!pokazi)}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-500 hover:text-fines-500"
        >
          {pokazi ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
    </label>
  );
}

/**
 * Prijavljen uporabnik brez aplikacije v FinOS (ali napaka pri preverjanju): samo to okno z Izhodom - brez glave,
 * menija in strani, ne glede na dostope znotraj aplikacije.
 */
export function NiDostopaAplikacije({ email, napaka }: { email?: string; napaka?: string }) {
  const [delam, setDelam] = useState(false);
  return (
    <Okvir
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
      <Button type="submit" hint="Odjavi se iz aplikacije" variant="primary" icon={LogOut} disabled={delam} className="w-full">
        Izhod
      </Button>
    </Okvir>
  );
}

/** Prijavno okno - aplikacija brez prijave ne pokaže ničesar drugega. Vsebuje tudi "Pozabljeno geslo". */
export function Prijava() {
  const [nacin, setNacin] = useState<"prijava" | "pozabljeno">("prijava");
  const [email, setEmail] = useState("");
  const [geslo, setGeslo] = useState("");
  const [pokaziGeslo, setPokaziGeslo] = useState(false);
  // potekla / neveljavna povezava iz e-maila se pokaže takoj ob odprtju
  const [napaka, setNapaka] = useState<string | null>(() => napakaPovezave());
  const [poslano, setPoslano] = useState(false);
  const [delam, setDelam] = useState(false);

  function preklopi(nov: "prijava" | "pozabljeno") {
    setNacin(nov);
    setNapaka(null);
    setPoslano(false);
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

  if (nacin === "pozabljeno")
    return (
      <Okvir naslov="Pozabljeno geslo" onSubmit={potrdiPozabljeno}>
        <p className="text-sm text-ink-600">
          Vpiši svoj e-mail. Poslali ti bomo povezavo, s katero nastaviš novo geslo.
        </p>
        <PoljeEmail email={email} setEmail={setEmail} />
        {/* Enako sporočilo ne glede na to, ali račun obstaja (ne razkrijemo, kateri e-maili so v sistemu). */}
        {poslano && (
          <SuccessText>
            Če račun s tem e-mailom obstaja, smo nanj poslali povezavo za novo geslo. Preveri pošto (tudi neželeno).
            Če e-maila ne dobiš, se obrni na administratorja.
          </SuccessText>
        )}
        {napaka && <ErrorText>{napaka}</ErrorText>}
        <Button type="submit" variant="sync" hint="Pošlji e-mail s povezavo za novo geslo" icon={Mail} size="lg" disabled={delam}>
          {delam ? "Pošiljam ..." : poslano ? "Pošlji znova" : "Pošlji povezavo"}
        </Button>
        <Button type="button" variant="neutral" hint="Nazaj na prijavno okno" icon={ArrowLeft} onClick={() => preklopi("prijava")}>
          Nazaj na prijavo
        </Button>
      </Okvir>
    );

  return (
    <Okvir naslov="Prijava" onSubmit={potrdiPrijavo}>
      <PoljeEmail email={email} setEmail={setEmail} />
      <PoljeGeslo
        oznaka="Geslo"
        hint="Vpiši geslo"
        geslo={geslo}
        setGeslo={setGeslo}
        autoComplete="current-password"
        pokazi={pokaziGeslo}
        setPokazi={setPokaziGeslo}
      />
      {napaka && <ErrorText>{napaka}</ErrorText>}
      <Button type="submit" hint="Prijavi se v aplikacijo" icon={LogIn} size="lg" disabled={delam}>
        {delam ? "Prijavljam ..." : "Prijava"}
      </Button>
      <button
        type="button"
        title="Pošlji si povezavo za novo geslo"
        onClick={() => preklopi("pozabljeno")}
        className="self-center text-sm font-medium text-fines-600 hover:text-fines-700 hover:underline"
      >
        Pozabljeno geslo?
      </button>
    </Okvir>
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
    <Okvir naslov="Novo geslo" onSubmit={potrdi}>
      <p className="text-sm text-ink-600">Vpiši novo geslo (vsaj {NAJMANJ_ZNAKOV} znakov). Velja za vse Fines aplikacije.</p>
      <PoljeGeslo
        oznaka="Novo geslo"
        hint="Vpiši novo geslo"
        geslo={geslo}
        setGeslo={setGeslo}
        autoComplete="new-password"
        pokazi={pokazi}
        setPokazi={setPokazi}
      />
      <PoljeGeslo
        oznaka="Ponovi geslo"
        hint="Še enkrat vpiši novo geslo"
        geslo={ponovi}
        setGeslo={setPonovi}
        autoComplete="new-password"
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
    </Okvir>
  );
}
