# Primerjava kosovnic

Stran: `/proizvodnja/orodja/primerjava-kosovnic`, Proizvodnja → Orodja.

## Priprava baze in sync

Skripti 027 (kosovnice) in **030_identi_uvoz.sql** (identi) se izvedeta ročno. Prejšnji atomski uvoz identov (RPC `spl_identi_uvozi_excel`, nekdanji 028/029) je odstranjen: celoten uvoz v enem stavku je presegel omejitev 8 s za vlogo `authenticated`. 030 ga v obstoječi bazi pobriše skupaj s stolpcem `spl_identi.uvoz_id` in na novo ustvari `spl_identi_uvozi`.

## Predelava obstoječih izdelkov

Pod izbranima kosovnicama po kliku Primerjaj je ločen načrt **Kaj potrebujem za predelavo?**. Izbereš smer 1 → 2 ali 2 → 1 in število obstoječih izdelkov (npr. 5). Enako število izvornih izdelkov se pretvori v ciljne.

Algoritem najprej ujema skupne celotne sestave z enako šifro in enako strukturo. Njihovi otroci se odstranijo iz nadaljnje zaloge ponovne uporabe. Nato ujema manjše sestave in posamezne komponente tudi med različnimi nadrejenimi sestavi. Vsaka pojavitev se porabi največ enkrat. Poti in količine so sledljive v listu Ponovna uporaba. Skupni deli izginejo iz seznama potreb, različni sestavi ostanejo kot delovni koraki tudi, ko imajo veliko skupnih otrok.

Privzeta nastavitev **Polizdelke 096/097 naroči cele** ohrani obdelane dele in zvarjence kot enoto za prevzem. Pri različnih zvarjencih ne predpostavi, da lahko iz enega povrneš surovino za drugega. Nastavitev je mogoče izključiti. Dele, ki so poškodovani ali jih ni mogoče odstraniti, izključi z Ne uporabi ponovno; izključitev prepreči tudi ponovno uporabo celotnega sestava, ki jih vsebuje.

**Odmontiraj in vrni:** kar od obstoječega izdelka po ujemanju ostane. Nedotaknjen sestav (npr. `099-20001141` črpalka vlaženja pri `100-165.0000010 → 100-165.0000000`) je ena vrstica; sestav, iz katerega so bili vzeti deli, je razvit do delov, ki ostanejo (razstavljen sestav brez ostanka izgine). Delno razstavljen polizdelek 096/097 je ena vrstica »Presodi« (ne razvijamo do surovin). Izključeni deli so označeni »Izključeno« in se ne vračajo. Ker ujemanje teče čez različne sestave, se pri prekrivnih opcijah (WT1 → WT2) skupni deli prenesejo, manjkajoči naberejo in vrne samo dejanski višek.

**Barvanje:** barvan kos je v kosovnici zapisan kot 097 z nazivom »… - barvanje …« in enim otrokom, nebarvanim kosom (npr. `097-10317 → 097-10178`). Tak ovoj je vedno meja (ne glede na nastavitev polizdelkov). Po ponovni uporabi enakih delov:
- nebarvan → barvan: enak nebarvan kos iz obstoječega izdelka gre na barvanje (tabela/list »Za barvanje«), ne naroča se nov;
- barvan → nebarvan: naroči/izdela se nov nebarvan kos, barvan gre na vračilo (»Barvan kos«);
- druga barva (UP1 ↔ UP2): nov kos + barvanje, obstoječi barvan na vračilo. Prebarvanje ni dovoljeno (odločitev 2. 12. 2026).
- **cel izdelek:** podstavki (naziv »Podstavek« / »UNIKAT - Podstavek«) in izdelki, katerih barvana izvedba ima v kosovnici samo nebarvano (npr. `100-330.000100 → 100-330`), se barvajo celi. Nebarvan → barvan: izdelek gre cel na barvanje. Barvan → nebarvan ali druga barva: ciljni se sestavi na novo, barvan gre cel na vračilo.

Barva se ne bere iz naziva, primerja se šifra ovoja in podpis otroka, zato novi barvani kosi v ERP delujejo brez vzdrževanja. Analiza podatkov (2. 12. 2026): 73 ovojev barvanja; 34 od 58 končnih UP izdelkov (100/110) ovoja nima in ima kosovnico enako nebarvani (barvanje gre prek kooperacije 123-10001 s prostim besedilom ali cel izdelek, npr. podstavki). Za te izvedbe aplikacija pokaže opozorilo; sistemska rešitev je dodati ovoje barvanja v ERP. Seznam za ERP pripravi `py scripts/barvanje_erp_izvoz.py data artifacts/Barvanje_ERP_posodobitev.xlsx` (UP izdelki, predlogi ovojev z dokazi iz naročil ELSTAB / prevzemov kooperacije, prosto besedilo 123-10001, nepopolne kosovnice). Opozori tudi na zelo kratke kosovnice (npr. `100-165.1005` ima v izvozu samo UTP kabel).

**Ukrep (48.01):** vsaka potreba ima ukrep po klasifikaciji, da je vnos v administrativni sistem enoličen:
- do 095 (material) in 098 (kooperacija): **Iz skladišča**, če je na zalogi, sicer **Naroči**;
- 096/097/099 in drugi sestavi: **Iz skladišča**, če so na zalogi, sicer **Proizvodnja (PN)**; pod PN so razvrščeni material in deli zanj (stolpec »Za« = šifra PN), podsestavi enako rekurzivno;
- 097 »- barvanje«, ki ga ni na zalogi: **Barvanje** (nov kos + kooperacija);
- **Sestav ostane**: obstoječi sestav s skupnimi deli (npr. vrata, ko se zamenja samo ročaj) nima PN, zamenjajo se samo deli pod njim (odločitev 2. 12. 2026).

**Izbira za izpis (48.01, ne shrani se):** pri vsaki potrebi je drobna kljukica. Odkljukaš, česar ne potrebuješ (velja za vse pod vrstico), dvojni klik na vrstico = samo ta v svojem sestavu. Primer `100-165.0005010 → 100-165.0000000`: po kosovnici so pri vratih potrebni steklo, držala, ročaj in vijaki, v praksi pa samo ročaj - dvojni klik na ročaj. Algoritem za vsako potrebo predlaga **par** iz ostanka obstoječega izdelka: v paru sestavov (določen po porabljenih skupnih delih) istovrsten del (ista klasifikacija, pri barvanju klasifikacija osnove) z najbolj podobnim nazivom. Par odkljukane potrebe samodejno **ostane v izdelku** (staro steklo, držala, vijaki) in se ne vrača; vrne se samo barvan ročaj. Ko v sestavu, ki ostane, kaj odkljukaš, uporabnik ve bolje od kosovnice: iz pripadajočega starega sestava se vrnejo samo pari še potrebnih delov, deli brez para (vzmet, distančniki) ostanejo v izdelku. Popravek s kljukico v »Odmontiraj in vrni« ali z dvojnim klikom (vrni samo ta del iz sestava; odpre tudi sestave nad njim). Izbira velja za izvoz prikazane smeri. Nedotaknjen sestav v »Odmontiraj in vrni« (npr. `099-20001141` črpalka vlaženja) ima pod sabo svoje dele; drobna izbira **Cel | Po delih** (privzeto Cel) pove, ali se vrne kot en ident (deli so sivo »V sestavu«, samo zaradi hierarhije) ali razstavljen po delih. Razlika z vrati `099-10094`: iz vrat so bili vzeti skupni deli, zato so vedno razstavljena.

Zaloga se upošteva šele po odšteti ponovni uporabi. Če sestav uporablja skupne otroke, ga predelamo/sestavimo; hkrati ne naročimo novega celotnega sestava. Sicer lahko zaloga celotnega sestava pokrije njegovo vejo. Ponujeni načrt daje prednost ponovni uporabi in ni optimizacija vseh možnih načinov razstavljanja ali dela.

**PDF za proizvodnjo** (`src/lib/predelavaPdf.ts`, standardna oblika `porociloPdf.ts`): dokument, ki se priloži delovnemu nalogu predelave. Naslov »Predelava vir → cilj«, osnovni podatki (delovni nalog iz polja »Delovni nalog« - številka dobi oznako DN, lahko je tudi kratek tekst; prazno = črta za ročni vpis; količina, izdelka, datum) in samo podatki za izvedbo: 1 Potrebujem (šifra, naziv, količina, EM, ukrep - delna zaloga v eni vrstici, npr. »5 iz skladišča, 4 naroči«; sestav, ki ostane, je vrstica skupine), 2 Odmontiraj in vrni (razstavljen sestav je skupina, cel sestav »Vrni cel sestav« z deli »v sestavu«), 3 Pošlji na barvanje (če je) in vedno na koncu Komentar (besedilo iz polja »Komentar« in 3-6 praznih črt za ročni vpis, kolikor je prostora na strani). Brez poti, zalog in navodil - te so v Excelu. Izvoz upošteva izbiro na zaslonu.

Obstoječi primerjalni Excel ostane enak in še vedno predstavlja material za novo izdelavo obeh alternativ, ne načrta predelave. Izvoz predelave je oblikovan Excel za tisk (ExcelJS, skupni slog v `src/lib/excelSlog.ts`; ležeče A4 na širino strani, glava tabele se ponovi na vsaki strani, številke strani) z listi:

- **Za izpis**: za tisk in vnos v administrativni sistem - Proizvodnja (PN), Barvanje, Izdaja iz skladišča, Naroči (manjka), Odmontiraj in vrni, na koncu kar po presoji ostane v izdelku / ni potrebno. Enake šifre za isti PN se seštejejo.
- **Hierarhija**: potrebni sestavi in komponente z ukrepom, količino, zalogo, prevzemom, preostalim in »Za«; nivoji se zlagajo.
- **Za barvanje** (če je): obstoječi kosi za barvanje s potmi.
- **Odmontiraj in vrni**: ostanek obstoječega izdelka (zložljiv po nivojih) s potmi.
- **Ponovna uporaba**: kateri sestavi/komponente so bili pokriti iz obstoječih izdelkov in na katerih poteh.
- **Navodila**: smer, količina, način polizdelkov, pravila ukrepov.

Celotna pot je v datoteki, na papir ne gre (področje tiskanja). ExcelJS ob hkratni nastavitvi `fitToPage` in `outlineProperties` zapiše neveljaven XML (Excel datoteke ne odpre), zato zložljive skupine uporabljajo privzeti povzetek pod skupino.

Preverjen primer `100-301.2002 → 100-301.2001`, 5 kosov: brez zaloge ima načrt (izvoz 2. 12. 2026, z razčlenitvijo PN) 27 preostalih vrstic in 38 povezav ponovne uporabe. Datoteka v `artifacts` je primer brez potrjenih zalog; aktualno zalogo uporabi izvoz v aplikaciji.

**096-10191** v priloženem Excelu nastopa pri `100-301.2001` na dveh poteh: 4 kosi pod `099-10368` in 5 kosov neposredno pod `099-10367` (skupaj 9). Pri `100-301.2002` nastopajo 4 kosi pod `099-10372`. Razlika za predelavo petih peči je zato po tem izvozu 25 kosov. To ni samodejno popravljeno kot napaka ERP; preveriti je treba obe izvorni vrstici kosovnice.

1. Preglej in ročno izvedi `supabase/migrations/027_primerjava_kosovnic.sql` po obstoječi 025, nato `030_identi_uvoz.sql`.
2. V povezano sync mapo dodaj dnevna izvoza `Identi.xlsx` in `Kosovnice.xlsx`.
3. Na strani Podatki sinhroniziraj Idente, Kosovnice in Material. Nova vira sodelujeta v ročnem, skupinskem in samodejnem syncu.

Poslovni podatki so v obstoječi `spl_identi` in novi `spl_kosovnice`. Potrebni sta še tabeli `spl_identi_uvozi` in `spl_kosovnice_uvozi`: čas, ime datoteke, pričakovano število vrstic in aktivacija popolnega uvoza.

Identi se uvozijo enako kot material: upsert po proizvodni šifri `sifra` v kosih po 500, nato se uvoz aktivira v `spl_identi_uvozi`. `spl_identi` je skupna tabela s FINES_WorkInstructions, zato se nobena šifra ne skrije ali izbriše; nove se dodajo, obstoječe posodobijo. Interni `id` ostane isti. `klasifikat` izračuna baza (`GENERATED ALWAYS`, `split_part(sifra, '-', 1)`). `risp_sifra` je ločena ERP šifra in se ne sme zamenjati za interni ID. Pisanje je dovoljeno vsem prijavljenim z dostopom (`fos_dostop`), ne samo `wi_admini`. Prekinjen uvoz pusti že vpisane kose, a uvoza ne aktivira; ponovitev ga dokonča.

Kosovnice se shranijo kot celoten nov posnetek z ohranjenim vrstnim redom in nivoji. Aktivacija preveri število vrstic; prekinjen uvoz ne spremeni aktivnega posnetka. Stari podatki ostanejo, brez brisanja. Veliki uvozi podaljšujejo zaklep. Nove tabele in funkcije so dostopne samo prijavljenim uporabnikom.

## Pravila primerjave

- En kos levega in en kos desnega končnega izdelka. Korenska ERP količina 0 pomeni osnovo 1.
- Količine postavk veljajo na neposrednega starša. Skupna količina je produkt količin po poti od korena.
- Aktivni privzeto vključujejo `AKTIVEN` in `AKTIVEN s posebnostjo` (tudi staro skrajšano obliko). `neaktiven=true` izključi ident. Prazni statusi in vsi ostali so v skupini Ostali. Podrobni statusi se preberejo iz podatkov.
- Strukturna primerjava primerja ident pod isto potjo nadrejenih sestavov. Premik istega materiala drugam zato ostane viden, tudi če je skupni seštevek enak. Ponovitve iste šifre pod istim staršem se seštejejo.
- Materialni pregled vsako alternativo ločeno pokriva z zalogo. Za prevzem uporabi `max(0, min(zaloga, razpolozljiva))`, kjer je `razpolozljiva = zaloga − potreba DN`. Pričakovane dobave in prosta zaloga, ki lahko vsebuje prihodnje prilive, niso osnova za prevzem.
- Zaloga sestava zapre njegovo vejo samo za pokrito količino. Preostanek razvijemo v otroke. Ista zaloga se znotraj alternative porabi največ enkrat; prednost imajo neposredne potrebe, nato globlji nivoji v vrstnem redu izvoza. Gre za določen predlog porabe, ne optimizacijo vseh možnih kombinacij.
- Brez potrjene zaloge se sestav razvije; list brez zaloge je prikazan kot manjkajoč. Odsotnost zapisa zaloge je posebej označena. Predlog ni rezervacija in ni naročilo skladišču.
- Izklop upoštevanja zaloge razvije kosovnico do listov in pokaže bruto materialne potrebe.
- Excel izvoz sledi trenutnemu pogledu, filtrom in razvrščanju.
- Kosovnici sta poimenovani IDENT 1 in IDENT 2 (tudi v rezultatih in Excelu), da se oznake ne zamenjajo z levo/desno izvedbo peči.
- Iskalnik komponent nad kosovnicama išče po proizvodni šifri, nazivu in šifri RISP brez razlikovanja šumnikov. Odpiranje poti je začasno; po čiščenju se ohrani prejšnje stanje razprtih/zaprtih sestavov. Zadetki so fluorescentno rumeni, puščici v glavi posamezne kosovnice premikata med pojavitvami.

## Posebnosti priloženih podatkov

Izvoz Identi vsebuje 8.976 vrstic in 8.975 različnih proizvodnih šifer. Ident `001-10026` je podvojen zaradi zadnjih prevzemov: ostala polja so enaka, zato se uporabi novejši datum prevzema z njegovo ceno in opozorilom. Če se razlikujejo druga polja, se uvoz ustavi.

Kosovnice vsebujejo 136.075 vrstic, 2.399 korenov in nivoje 1–9. 62 vrstic nima proizvodne šifre/naziva. Ohranijo se pod oznako `RISP:<šifra>` z opozorilom; povezava na zalogo se ne ugiba.

## Lokalni predogled brez posegov v bazo

Za testiranje pred izvedbo SQL je dodan prijavljen lokalni predogled datotek iz `data`. Na strežniku mora biti nastavljeno `KOSOVNICE_LOKALNI_PREDOGLED=1`. Ob opozorilu o nepripravljeni bazi izberi **Lokalni predogled Excelov**. Kosovnice in identi se preberejo lokalno, zaloga pa iz obstoječe baze. Predogled ne izvaja synca ali zapisov v bazo. Endpoint brez te nastavitve vrne 404 in vedno zahteva veljavno prijavo.

Preverjanje: `node --test tests/kosovnice.test.cjs`, `npm run lint`, `npm run build`.

## Navodilo za uporabnike (video + PDF)

Opis: `navodila/opisi/predelava-kosovnic.mjs` (4 poglavja: Primerjava za predelavo, Potrebujem, Odmontiraj in vrni, PDF za proizvodnjo; primer `100-165.0005010 → 100-165.0000000`). Generator je prenesen iz RabljenaOprema (`navodila/generator.mjs`): aplikacija na :3001, prijava ročno enkrat v odprtem brskalniku (seja v `navodila/.prijava.json`, ni v gitu), navodilo samo bere - v bazo se nič ne zapiše. Zagon: `npm --prefix navodila run navodila -- predelava-kosovnic` (`--samo-pdf` za popravke PDF). Objava v aplikacijo (`--objavi`) še ni mogoča: manjka bucket `fp-navodila` in ikona videa v oknu "i".
