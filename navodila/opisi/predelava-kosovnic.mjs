// Navodilo: Primerjava kosovnic - predelava (verzije 47.01, 48.01).
// Generiranje (iz korena projekta): npm --prefix navodila run navodila -- predelava-kosovnic
// Navodilo samo bere (primerjava in izvoz) - v bazo se nič ne zapiše.
// Primer: barvana peč 100-165.0005010 (FBM-60S WT UP1) → nebarvana 100-165.0000000; pri vratih se zamenja samo ročaj.

const VIR = "100-165.0005010";
const CILJ = "100-165.0000000";

const predelava = (p) => p.locator("section", { has: p.getByRole("heading", { name: "Kaj potrebujem za predelavo?" }) }).last();
const razdelek = (p, naslov) => predelava(p).locator("section", { has: p.getByRole("heading", { name: naslov, exact: true }) }).last();
const vrstica = (p, naslov, sifra) => razdelek(p, naslov).locator("tbody tr", { has: p.getByRole("button", { name: sifra, exact: true }) });
const vrni = (p) => razdelek(p, "Odmontiraj in vrni");
/** Izrez tabele za PDF: glava + vrstice od sifre "od" do "do", stolpci do vključno stolpca "zadnji" (brez dolgih navodil). */
const izrez = (naslov, od, do_, zadnji) => (p) => [
  razdelek(p, naslov).locator("thead th").first(),
  vrstica(p, naslov, od).locator("td").first(),
  vrstica(p, naslov, do_).locator("td").nth(zadnji),
];

export default {
  naslov: "Primerjava kosovnic - predelava",
  aplikacija: "Production",
  verzije: ["47.01", "48.01"],
  // Izbrana identa ostaneta v brskalniku (kot po ročni izbiri); smer 2 → 1 = iz identa 2 naredi ident 1.
  shramba: { "fines-primerjava-kosovnic": { sifre: [CILJ, VIR], namen: "pregled" } },
  zacetek: () => "/proizvodnja/orodja/primerjava-kosovnic",
  pocakaj: (p) => p.locator("button[aria-haspopup=listbox]").nth(1),
  funkcije: [
    {
      naslov: "Primerjava za predelavo",
      kdaj: "Obstoječo peč predelaš v drugo izvedbo (npr. barvano v nebarvano ali z WT v izvedbo brez WT).",
      koraki: [
        { naslov: "Namen primerjave: klikni »Predelava«", cilj: (p) => p.getByRole("button", { name: "Predelava", exact: true }), dejanja: [{ klik: true }] },
        {
          naslov: "Izberi peč, ki jo imaš, in peč, ki jo rabiš",
          cilj: (p) => p.locator("button[aria-haspopup=listbox]").nth(1),
        },
        { naslov: "Klikni »Primerjaj«", cilj: (p) => p.getByRole("button", { name: /Izračunaj/ }), dejanja: [{ klik: true }], drziPo: 1500 },
        {
          naslov: "Preveri smer: Imam → Potrebujem",
          cilj: (p) => predelava(p).getByRole("button", { name: "2 → 1", exact: true }),
          slika: { rezultat: "Načrt predelave: smer, količina peči, delovni nalog in izvoz.", obmocje: (p) => [predelava(p).locator("h3").first(), predelava(p).getByRole("button", { name: "2 → 1", exact: true }), predelava(p).getByLabel("Delovni nalog")] },
        },
        { naslov: "Ukrep se določi sam po klasifikaciji", dogodek: true },
      ],
      dobroVedeti: [
        "Smer »2 → 1« = iz identa 2 (peč, ki jo imaš) narediš ident 1.",
        "Skupni deli se prenesejo iz stare peči - v tabelah jih ni.",
        "Poškodovane dele izključi v »Ne uporabi ponovno«.",
      ],
      pozor: "Preveri smer: v stavku »Imam … → potrebujem …« mora biti »Imam« peč, ki jo predelaš.",
    },
    {
      naslov: "Potrebujem: kaj res rabiš",
      kdaj: "Kosovnica pove več, kot v praksi zamenjaš - npr. pri vratih samo ročaj, steklo in držala ostanejo.",
      koraki: [
        {
          naslov: "Ukrep: PN, Iz skladišča ali Naroči",
          cilj: (p) => vrstica(p, "Potrebujem", "097-10178"),
          slika: { opis: "Do 095 in 098 skladišče (naroči, če manjka), 096/097/099 PN, če ni na zalogi.", obmocje: izrez("Potrebujem", "099-10137", "060-10118", 7) },
        },
        { naslov: "Dvojni klik na ročaj = samo ta v sestavu", cilj: (p) => vrstica(p, "Potrebujem", "096-10343"), dejanja: [{ dvoklik: true }], drziPo: 1600 },
        {
          naslov: "Steklo, držala in vijaki so odkljukani",
          cilj: (p) => vrstica(p, "Potrebujem", "027-10089").locator("input[type=checkbox]"),
          slika: { rezultat: "V vratih potrebuješ samo ročaj; ostalo je sivo in prečrtano.", obmocje: izrez("Potrebujem", "099-10135", "060-10202", 7) },
        },
        { naslov: "Star istovrsten del ostane v peči", dogodek: true },
      ],
      dobroVedeti: [
        "Kljukica izključi vrstico z vsem pod njo; klik znova jo vrne.",
        "»Ponastavi« v naslovu tabele vrne vse vrstice.",
        "Izbira se ne shrani - velja za izvoz, ki ga narediš zdaj.",
      ],
      pozor: "Odkljukaj samo, kar res ostane na peči - PDF gre v montažo.",
    },
    {
      naslov: "Odmontiraj in vrni",
      kdaj: "Vidiš, kaj montaža odmontira s stare peči in vrne v skladišče kot višek.",
      koraki: [
        {
          naslov: "Iz vrat se vrne samo barvan ročaj",
          cilj: (p) => vrstica(p, "Odmontiraj in vrni", "097-10107"),
          slika: { opis: "Staro steklo, držala in vijaki ostanejo na vratih (par odkljukanih delov).", obmocje: izrez("Odmontiraj in vrni", "099-10093", "099-20001141", 4) },
        },
        { naslov: "Cel sestav: klikni »Cel« ali »Po delih«", cilj: (p) => vrstica(p, "Odmontiraj in vrni", "099-20001141").getByRole("button", { name: "Po delih" }), dejanja: [{ klik: true }], drziPo: 1500 },
        {
          naslov: "Po delih: vsak del črpalke se vrne posebej",
          cilj: (p) => vrstica(p, "Odmontiraj in vrni", "099-20001141"),
          slika: { rezultat: "Črpalka je razstavljena - vsak del ima svojo kljukico.", obmocje: (p) => [vrstica(p, "Odmontiraj in vrni", "099-20001141"), vrstica(p, "Odmontiraj in vrni", "060-10058")] }
        },
      ],
      dobroVedeti: [
        "»Cel« = en ident na zalogo, deli so sivo »V sestavu«.",
        "Odkljukano ostane v peči in se ne vrača; dvojni klik = vrni samo ta del.",
        "Višek gre skupaj v eni škatli ali na paleti s PDF navodilom v skladišče.",
      ],
      pozor: "Barvanega kosa ni mogoče uporabiti za nebarvano peč - vedno gre na vračilo.",
    },
    {
      naslov: "PDF za proizvodnjo",
      kdaj: "Pripraviš navodilo, ki ga natisneš in daš v A4 zabojnik PREDELAVA v montaži.",
      koraki: [
        { naslov: "Vpiši delovni nalog", cilj: (p) => predelava(p).getByLabel("Delovni nalog"), dejanja: [{ tipkaj: true, besedilo: "123456", pocisti: true }] },
        {
          naslov: "Po želji napiši komentar za montažo",
          cilj: (p) => predelava(p).getByLabel("Komentar za PDF"),
          dejanja: [{ tipkaj: true, besedilo: "Steklo pusti na vratih.", pocisti: true }],
          slika: { opis: "Komentar je na PDF vedno zadnji, s praznimi črtami za ročni vpis.", obmocje: (p) => [razdelek(p, "Komentar").locator("h3"), predelava(p).getByLabel("Komentar za PDF")], sirina: 760 },
        },
        { naslov: "Izvoz: izberi »PDF za proizvodnjo«", cilj: (p) => predelava(p).getByLabel("Format izvoza"), dejanja: [{ izberi: true, vrednost: "pdf" }] },
        {
          naslov: "Klikni »Prenesi«",
          cilj: (p) => predelava(p).getByRole("button", { name: /Prenesi dokument predelave/ }),
          dejanja: [{ klik: true }],
          slika: { opis: "PDF: 1 Potrebujem, 2 Odmontiraj in vrni, 3 Barvanje (če je), Komentar.", obmocje: (p) => [predelava(p).getByLabel("Format izvoza"), predelava(p).getByRole("button", { name: /Prenesi dokument predelave/ })] },
        },
        { naslov: "Natisni in daj v zabojnik PREDELAVA", dogodek: true },
      ],
      dobroVedeti: [
        "PDF ima samo podatke za montažo; zaloge in poti so v Excelu.",
        "Delovni nalog je lahko tudi kratek tekst, če naloga še ni.",
        "Montaža sledi PDF-ju; višek in končano peč pošlje v skladišče hkrati.",
      ],
      pozor: "Izvoz velja za prikazano smer in izbiro - najprej uredi tabele, nato prenesi PDF.",
    },
  ],
};
