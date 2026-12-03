"use client";

// RAZVOJ → Analiza kosovnic: "Ni napaka" - razvoj označi ugotovitev kot preverjeno in pravilno (z opombo),
// za to kosovnico ali povsod (vse kosovnice s to komponento in tem pravilom). Takšna se ne prikazuje več.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCheck, Undo2 } from "lucide-react";
import { PRAVILA, type Ugotovitev } from "@/lib/razvojAnaliza";
import { iskalnikPreverjenih, naloziPreverjene, oznaciNiNapaka, razveljaviPreverjeno, type Preverjeno } from "@/lib/razvojPreverjeno";
import { formatDatumUra } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { FilterPolje, FilterPreklopnik } from "@/components/ui/Filtri";
import { Modal } from "@/components/ui/Modal";
import { ErrorText } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";

type Ctx = {
  najdi: (u: Ugotovitev) => Preverjeno | undefined;
  /** null = tabela še ni pripravljena (migracija 049) ali napaka pri branju. */
  napaka: string | null;
  /** Zapisi so prebrani iz baze (vsaj enkrat). */
  nalozeno: boolean;
  oznaci: (u: Ugotovitev) => void;
  razveljavi: (z: Preverjeno) => Promise<void>;
};

const PreverjenoCtx = createContext<Ctx>({ najdi: () => undefined, napaka: null, nalozeno: false, oznaci: () => {}, razveljavi: async () => {} });
export const usePreverjeno = () => useContext(PreverjenoCtx);

const POLJE =
  "w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-base focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:text-sm";

export function PreverjenoProvider({ children }: { children: ReactNode }) {
  const obvesti = useToast();
  const [zapisi, setZapisi] = useState<Preverjeno[]>([]);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [nalozeno, setNalozeno] = useState(false);
  const [okno, setOkno] = useState<Ugotovitev | null>(null);

  const osvezi = useCallback(
    () =>
      naloziPreverjene()
        .then((z) => {
          setZapisi(z);
          setNapaka(null);
          setNalozeno(true);
        })
        .catch((e: Error) => setNapaka(/fp_kos_preverjeno/.test(e.message) ? "Tabela za »Ni napaka« še ne obstaja - zaženi migracijo 049_razvoj_preverjeno.sql." : e.message)),
    [],
  );
  useEffect(() => {
    void osvezi();
  }, [osvezi]);

  const najdi = useMemo(() => iskalnikPreverjenih(zapisi), [zapisi]);
  const razveljavi = useCallback(
    async (z: Preverjeno) => {
      try {
        await razveljaviPreverjeno(z.id);
        obvesti("success", "Ugotovitev je spet odprta.");
        await osvezi();
      } catch (e) {
        obvesti("error", (e as Error).message);
      }
    },
    [obvesti, osvezi],
  );
  const vrednost = useMemo<Ctx>(() => ({ najdi, napaka, nalozeno, oznaci: setOkno, razveljavi }), [najdi, napaka, nalozeno, razveljavi]);

  return (
    <PreverjenoCtx.Provider value={vrednost}>
      {children}
      {okno && (
        <OknoNiNapaka
          u={okno}
          zapri={() => setOkno(null)}
          shrani={async (povsod, opomba) => {
            await oznaciNiNapaka(okno, povsod, opomba);
            obvesti("success", povsod ? "Označeno: ni napaka povsod, kjer je ta komponenta." : "Označeno: ni napaka.");
            setOkno(null);
            await osvezi();
          }}
        />
      )}
    </PreverjenoCtx.Provider>
  );
}

function OknoNiNapaka({ u, zapri, shrani }: { u: Ugotovitev; zapri: () => void; shrani: (povsod: boolean, opomba: string) => Promise<void> }) {
  const [obseg, setObseg] = useState<"ta" | "povsod">("ta");
  const [opomba, setOpomba] = useState("");
  const [shranjujem, setShranjujem] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);
  return (
    <Modal
      open
      title="Ni napaka"
      onClose={zapri}
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri brez shranjevanja" onClick={zapri}>
            Prekliči
          </Button>
          <Button
            variant="success"
            icon={CheckCheck}
            hint="Shrani - ugotovitev se ne bo več prikazovala (filter »Ni napaka« jo pokaže)"
            disabled={!opomba.trim() || shranjujem}
            onClick={async () => {
              setShranjujem(true);
              try {
                await shrani(obseg === "povsod", opomba);
              } catch (e) {
                setNapaka((e as Error).message);
                setShranjujem(false);
              }
            }}
          >
            Shrani
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2">
          <div className="font-semibold">{PRAVILA[u.koda].naslov}</div>
          <div>
            <span className="font-mono text-xs">{u.kosovnica}</span>
            {u.komponenta && (
              <>
                {" "}
                · <span className="font-mono text-xs">{u.komponenta}</span> {u.komponentaNaziv}
              </>
            )}
          </div>
          <div className="text-ink-600">{u.opis}</div>
        </div>
        {u.komponenta && (
          <FilterPreklopnik
            label="Velja za"
            value={obseg}
            onChange={setObseg}
            options={[
              { value: "ta", label: "Samo to kosovnico", hint: `Ni napaka samo v kosovnici ${u.kosovnica}` },
              { value: "povsod", label: "Povsod", hint: `Ni napaka v nobeni kosovnici s komponento ${u.komponenta} za pravilo »${PRAVILA[u.koda].naslov}«` },
            ]}
          />
        )}
        <FilterPolje label="Zakaj ni napaka *">
          <textarea
            value={opomba}
            onChange={(e) => setOpomba(e.target.value)}
            rows={3}
            autoFocus
            placeholder="npr. del za HV-B se uporablja tudi v HV-C (enaka izvedba)"
            title="Kratko pojasnilo - vidijo ga vsi v razvoju"
            className={POLJE}
          />
        </FilterPolje>
        <p className="text-xs text-ink-500">Ugotovitev se skrije iz analize, kartic, plana popravkov in izvoza. Pokaže jo filter »Ugotovitve: Ni napaka«, kjer jo lahko spet odpreš.</p>
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </div>
    </Modal>
  );
}

/** Gumb pod opisom ugotovitve: "Ni napaka" ali (če je že označena) kdo in zakaj + Razveljavi. */
export function GumbNiNapaka({ u }: { u: Ugotovitev }) {
  const { najdi, napaka, oznaci, razveljavi } = usePreverjeno();
  const z = najdi(u);
  if (z)
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ok-600">
        <CheckCheck className="h-3.5 w-3.5" />
        <b>Ni napaka{z.kosovnica === null ? " (povsod)" : ""}:</b> {z.opomba}
        <span className="text-ink-500">
          {z.avtor} · {formatDatumUra(z.created_at)}
        </span>
        <Button
          size="sm"
          variant="primary"
          icon={Undo2}
          hint="Razveljavi - ugotovitev bo spet odprta"
          onClick={(e) => {
            e.stopPropagation();
            void razveljavi(z);
          }}
        >
          Razveljavi
        </Button>
      </span>
    );
  if (napaka) return null;
  return (
    <Button
      size="sm"
      variant="success"
      icon={CheckCheck}
      hint="Preverjeno, ni napaka - ne prikazuj je več"
      onClick={(e) => {
        e.stopPropagation();
        oznaci(u);
      }}
    >
      Ni napaka
    </Button>
  );
}
