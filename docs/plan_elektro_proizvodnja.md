# Delovni plan za elektro montažo in proizvodnjo - izhodišče

Stanje 30. 11. 2026. Povzetek razprave in preverjanja kode ter baze (zadnji uvoz nalogov, kosovnic, materiala in poročanega dela). Odločitve so v poglavju 10. **Fazi 1 (vezava) in 2 (kontrola plana elektro) sta sprogramirani 1. 12. 2026**, glej poglavje 11.

## 1. Cilj in koncept

- **Montaža** ostane točno taka, kot je: ročno zlaganje krovnih nalogov, kontrola plana glede na naročila kupcev. Montažni plan je vir za vse ostalo.
- **Elektro in proizvodnja** imata vsaka dve vrsti dela:

| Vrsta dela | Elektro | Proizvodnja | Kdo je kupec | Kako pride v plan |
|---|---|---|---|---|
| Na zalogo (svoj delovni nalog) | elektro plošče, ožičenja | osnove, vrata, stranice, cevi, zatiči | elektro: montaža; proizvodnja: montaža in elektro | ročno, s pomočjo kontrole plana in predlogov |
| Na nalogu izdelka (isti DN in krovni kot montaža) | vezava izdelka med montažo, pred testiranjem | mali izdelki in polizdelki, približno 1 teden pred montažo | isti nalog v montaži | samodejno iz plana montaže |

- Vrstni red za ploščo: proizvodnja (pločevina) -> elektro (ožičenje, plošča) -> montaža -> elektro vezava -> testiranje. Nekateri elektro polizdelki imajo torej tudi normativ proizvodnje.
- **Najprej samo elektro**, nato proizvodnja.

## 2. Mnenje

Koncept je pravilen. Predlagana je ena sprememba pogleda: ne gradimo "avtomatskega planiranja", ampak dve ločeni stvari:

1. **Vezano delo** (vezava, kasneje mali polizdelki proizvodnje): plan ga izračuna iz plana montaže. Planer ga ne vnaša.
2. **Delo na zalogo**: planer ga postavlja ročno kot v montaži, sistem mu pove kaj, koliko, do kdaj in kaj ga čaka. Samodejen predlog pride šele, ko se kontroli zaupa.

Popolnoma samodejnega razporejanja ne priporočam: normativi, kosovnice in roki niso dovolj popolni, plan, ki se sam premika, pa hitro izgubi zaupanje. Obstoječe pravilo plana je tudi, da se postavitve ne premikajo same.

## 3. Kaj kažejo podatki

### Vezava in delo na zalogo se dobro ločita
ERP že ima tri elektro operacije (poročano delo `fp_por_delo`, od januarja do 30. 11. 2026):

| Operacija | Ure | Kje |
|---|---|---|
| 15 Vezava proizvoda | 633 | 100: 567 h, 099: 54 h |
| 16 Vezava ožičenja | 523 | 099: 460 h, 100: 42 h, 111: 21 h |
| 17 Izdelava ožičenja | 398 | 099: 323 h, 100: 71 h, 111: 5 h |

Delo na zalogo je torej večje od vezave (približno 60 : 40). Brez njega plan elektro nima smisla.

### Vezava res teče med montažo
- 18 krovnih: 4 % ur vezave pred začetkom montaže, 15 / 11 / 20 / 19 / 27 % po petinah trajanja, 3 % po koncu. Enakomerna razporeditev je dober približek, z rahlim poudarkom na koncu.
- Na posameznem nalogu (233 nalogov) vezava traja tipično 1-2 delovna dneva v kosu in konča mediano 4 koledarske dni pred zadnjim sestavljanjem. Plan na dan je torej **rezervacija kapacitete**, ne urnik po pečeh.

### Normativi elektro so uporabni
- Vezava: 538 h porabljenih proti 603 h po normativu (232 nalogov).
- Plošče in ožičenja: 622 h proti 670 h (83 nalogov).
- Vsota je torej približno 10 % pod normativom. To ne pove nič o posamezni šifri.

### Kapaciteta je največje tveganje
- En delavec opravi **94 %** ur operacij 15-17 (1457 od 1554 h). Dopust ali bolniška ustavi elektro in z zamikom montažo.
- November: poročanih 183 h, kapaciteta 1 oseba x 7 h x 21 dni = 147 h.
- Odprto po normativih: vezava 222 h, zaloga 193 h. Po rokih ERP je do konca decembra (vključno z zapadlim novembrom) **200 h**, december ima 22 delovnih dni x 7 h = **154 h**. Prekoračitev je torej vidna že danes (minus okoli 10 % zaradi normativov, brez praznikov in dopustov).
- Primer iz razprave računa 8 h/dan, plan uporablja 7 h/dan na osebo (`fp_oddelki.ure_na_dan`).

### Potrebe montaže po ploščah se dajo izračunati, a samo iz kosovnic
- V izvozu "Kreiranje izdaj" (`fp_doi_izdaje`) je `planirano` za lastne polizdelke pri preverjenih ploščah in ožičenjih vedno 0. Potrebe po nalogih tam **ni**, zato logike Pripravljenosti materiala ni mogoče samo prekopirati.
- Uporabno pa je `porabljeno` (že izdano na nalog).
- Vsoto potrebe brez datuma in naloga ima `spl_material.planirano_proizvodnja`.
- **Preizkus**: razbitje kosovnic (`spl_kosovnice`) po odprtih nalogih, potreba = razpisano x kosovnica - porabljeno, primerjava z ERP pri 26 elektro polizdelkih: 20 se ujema natančno, 3 odstopajo za 1-2 kosa. Ostanejo:
  - 099-10156 (170 proti 30): ERP ne šteje nalogov s statusom "Predviden", brez njih je natančno 30. Torej pojasnjeno.
  - 099-10205 (19 proti 27) in 099-10208 (nič proti 10): nepojasnjeno, možno je, da se nalog in aktivna kosovnica razlikujeta.
- `planirano_proizvodnja` je torej odlična **samodejna kontrola** izračuna.
- Od 58 odprtih šifer 100/111 jih ima 52 aktivno kosovnico. Za 6 brez nje potreba ne bo vidna in mora biti označena.

### Plan je danes samo montaža
- Vse postavitve v `fp_plan_postavitve` so oddelek montaža. Elektro nima postavitev, zato ni starih podatkov za selitev.
- Zadnji začetek v planu montaže je 17. 12. 2026, polizdelki pa imajo roke do marca 2027. Za oddaljene naloge datuma montaže iz plana ni.

## 4. Rešitev A: vezano delo (vezava)

Vezava se **izračuna**, ne shrani kot kopija:

- vir: postavitev montaže (nalogi, kosi, dnevi iz `razporedi`),
- ure: planirani kosi x `normativ_elektro` istih nalogov,
- dnevi: enaki kot pri postavitvi montaže, razdeljeno v razmerju montažnih ur po dnevih (10 kosov x 0,5 h = 5 h, 5 enakih dni -> 1 h/dan),
- premik, skrajšanje ali odstranitev postavitve montaže samodejno premakne vezavo.

Zakaj ne kopija: pri vsakem premiku montaže bi jo bilo treba usklajevati, podatka bi se prej ali slej razšla.

**Prikaz**: na isti celici "Elektro montaža" en zložen pas "Vezava" (svetlejša, črtkana barva, zaklenjen, klik odpre razčlenitev po krovnih in montažo). Pas **porabi kapaciteto celice**, ročne postavitve plošč pa dobijo preostanek. Druga celica za vezavo bi bila napačna, ker isti človek dela oboje.

**Ročni popravek**: ob krovnem po potrebi shranimo samo odstopanje (npr. drug začetek, konec ali "brez vezave"). Priporočam šele, ko se pokaže potreba.

Kako se loči vezava od dela na zalogo (predlog privzetega pravila):
- nalog je na planu montaže in ima `normativ_elektro` > 0 -> vezava,
- `normativ_elektro` > 0 in `normativ_montaza` = 0 -> delo na zalogo.
- **Predpona šifre ni dovolj**: vitrini SCH 099-10397 in 099-10398 imata montažo 1,9-2,0 h in vezavo 0,3 h, 099-30101715 (povezovalni komplet) pa 0,19 h montaže in 0,59 h elektro. Zato je potrebna ročna izjema po šifri (npr. polje "elektro: vezava / zaloga").

## 5. Rešitev B: kontrola plana "kupec = montaža"

Enak panel kot v montaži, vir vrstic pa niso naročila, ampak potrebe po polizdelkih.

1. **Potreba**: vsak odprt nalog montaže x kosovnica - že izdano. Kosovnica se razbija do prvega polizdelka, ki se vodi na zalogi ali ima svoj nalog (skozi fantomske sestave naprej). Primer: peč FB5-S CL E1 -> sestav 099-60101885 (zaloga in nalog: nič) -> podsestav 099-10108 (zaloga, nalogi).
2. **Datum potrebe**: začetek montaže naloga v planu minus rezerva (nastavljivo). Če naloga ni v planu, datum začetka oziroma rok iz ERP, posebej označen kot "ocena".
3. **Pokritje po vrsti (FIFO po datumu)**: zaloga -> odprti nalogi elektro -> manjka. Pri nalogu, ki je na planu elektro, velja konec postavitve, sicer rok iz ERP.
4. **Dve ravni**: plošča je kupec ožičenja (099-10365 potrebuje 099-10366 in 099-10235). Potreba ožičenja nastane iz naloga plošče, datum je začetek plošče v planu elektro.
5. **Varnostna zaloga**: potreba za montažo in dopolnitev minimuma (`min_zaloga`) sta ločeni. Prva je rdeča, druga samo opozorilo, sicer bi bilo rdeče skoraj vse.

Statusi: na zalogi · na planu pravočasno · na planu prepozno · nalog je, ni na planu · ni naloga (odpreti DN) · samo pod minimumom · ni kosovnice.

Pogled, ki ga planer dejansko potrebuje, je **po polizdelku**: zaloga, potreba po dnevih, projekcija zaloge, prvi dan primanjkljaja, katero montažo ustavi. Klik na vrstico označi nalog, vlečenje ga postavi v plan.

Primer, ki bi ga kontrola pokazala danes: **099-10366 (Ožičenje OC-B-HTB NEW)**: zaloga 0, potreba 30, nalog 30 kosov z začetkom v januarju. Pravočasno je le, če se plošči 099-10365 in 099-10377 ne začneta prej.

## 6. Rešitev C: pomoč pri zlaganju (kasneje)

Gumb "Predlagaj" za označene naloge: najpoznejši začetek, pri katerem je nalog končan do potrebe, ob upoštevanju vezave in obstoječih postavitev. Predlog je predogled, planer ga potrdi ali spremeni. Združevanje podobnih (isti polizdelek v več nalogih) kot namig.

## 7. Proizvodnja (kasneje)

**Opažena napaka je potrjena**: postavitev na katerokoli celico vzame ves `n.ure["P"]` (`urePostavitve`, `ureNalogov` v `src/lib/plan.ts`), operacij ne upošteva.

**Povezovalna tabela že obstaja** (migracija 040, samo plan je ne uporablja):
- `fp_operacije`: 10 operacij s privzeto celico. Programiranje in Razrez -> Razrez, Uporovno varjenje -> Varjenje točkovno, Brušenje -> Brušenje. Krivljenje in Varjenje nimata privzete celice (izbira ob planu).
- `fp_normativi_operacije`: 1270 vrstic, že napolnjeno. Vsote se ujemajo z normativom proizvodnje.

Kaj manjka:
- **Dovoljene celice**: ena operacija ima lahko več celic (Krivljenje 1 / 2, Varjenje malo / veliko). Potrebna je vezna tabela operacija - celica.
- **Pokritost**: 096 200/226, 097 134/188, 099 94/164, 110 43/198, **100 0/646 in 111 0/34**. Ravno 100 so mali polizdelki na nalogu montaže (odprtih približno 963 h). Brez tega se proizvodnje na nalogu izdelka ne da razdeliti po celicah.
- Vijaki, Vrtanje, Folija in Sestavljanje gredo na "Dodatno delo", ki se **ne šteje v "oddelek skupaj"**. Kapaciteta proizvodnje bi bila prikazana napačno.
- Postavitev in razporejeni kosi morajo dobiti **operacijo** (ključ nalog + operacija), sicer se isti kosi na razrezu in krivljenju štejejo dvojno. To je največji poseg v kodo.

**Kako voditi brez 5 ročnih vlečenj na nalog**: enota planiranja je nalog, ne operacija. Planer postavi nalog enkrat, sistem ustvari verigo operacij po vrstnem redu tehnologije na privzete celice, vsak člen pa se lahko posebej premakne. Opozorilo, če je krivljenje pred razrezom. Napredek po operaciji pride iz poročanega dela (štempljanje), ker količina "izdelano" velja samo za cel nalog.

**Vezano delo proizvodnje** uporabi isti mehanizem kot vezava: okno N dni pred začetkom montaže (privzeto 5 delovnih dni), ure po operacijah na celice. **Testiranje** je enak primer z oknom ob koncu montaže.

## 8. Problemi in možne komplikacije

Podatki:
1. **Elektro normativ na kovinskih delih**: 28 šifer 096 in 27 šifer 097 ima `normativ_elektro` > 0, pogosto enak kot nadrejeni sestav (npr. 1,044 h na 099-10364, 097-10612 in 096-11090). Nevarnost dvojnega štetja. Pregledati.
2. **Dvojno štetje sestav - podsestav**: 099-10364 ima 1,044 h, podsestav 099-10365 0,891 h, ožičenji dodatnih 0,60 in 0,25 h. Ali je vsak normativ samo lastno delo ali skupno?
3. **Kupljena ožičenja**: 098-10020, 10021, 10022 in druga imajo dobavitelja (Toprema) in elektro normativ. Če se kupujejo, sodijo k dobavam, ne k elektru.
4. **Nape** (npr. 100-330, 100-331, 100-208): elektro 0,4 h, montaža 0. Vezave ni na kaj pripeti, če gre nalog mimo plana montaže. Enako jih pravilo iz poglavja 4 uvrsti med zalogo.
5. **Operaciji 16 in 17 na nalogih 100 in 111** (138 h): nekatera ožičenja nastanejo neposredno na nalogu peči. Njihov čas je pred montažo, ne med njo.
6. Kosovnica je trenutna, nalog pa je bil morda odprt po starejši.
7. Katero polje v ERP zanesljivo pove, ali se polizdelek vodi na zalogi ali je fantom? Preizkus je uporabil približek (ima nalog, zalogo, minimum ali planirano potrebo).

Plan in koda:
8. `razporedi` danes polni vsak dan do polne kapacitete: 5 h vezave bi v celoti padlo na prvi dan. Enakomerna razporeditev je nov način, ne nastavitev.
9. **Ključ kosov je nalog**: če montaža planira 40 od 100 kosov, se vezava računa na 40.
10. **Zaključeni nalogi izginejo iz uvoza**: ključ postavitve je samo številka naloga, zato se vezava ne da več izračunati. Uporabiti zadnji znan zapis iz starejših uvozov ali ob shranjevanju montaže shraniti ure elektro. Pomembno za produktivnost za nazaj.
11. Postavitve montaže brez seznama nalogov (ročne ure) in proste naloge vezave nimajo. Pokazati kot opozorilo.
12. Kapaciteta je na celico, celica pa je ena oseba. Dopust se vpiše na dan, sistem mora takoj pokazati posledico za vezavo.
13. Premik montaže spremeni elektro drugega planerja. Potrebno je **opozorilo o spremembi** ("vezava se je premaknila, 2 plošči sta zdaj prepozni").
14. Krog: elektro prepolno -> montaža čaka. Montažni plan naj ob vlečenju pokaže obremenitev elektra, ne sme pa je samodejno upoštevati.
15. Vpliv na izpise: PDF, TV objave, Kontrola produktivnosti in Zamude berejo postavitve. Za elektro morajo znati tudi izračunano vezavo. Operacija 15 se pripiše vezavi, 16 in 17 nalogom na zalogo.
16. Razbitje kosovnic (136.079 vrstic) naj teče na strežniku (SQL pogled ali funkcija), ne v brskalniku.

Organizacija:
17. Kontrola je vredna toliko, kot je popoln plan montaže. Obzorje montaže 2-3 tedne je za elektro premalo, ker imajo plošče več ravni.
18. Prvi vnos je največji strošek: okoli 20 odprtih nalogov na zalogo. Za elektro obvladljivo, za proizvodnjo (68 nalogov 097 in 20 nalogov 096) šele s samodejno verigo.

## 9. Faze

| Faza | Vsebina | Kdaj je končana |
|---|---|---|
| 0 | Pregled elektro normativov (točke 1-5 iz poglavja 8) | Vsaka šifra ima jasno: vezava, zaloga, kupljeno ali napaka |
| 1 | Izračunana vezava na planu elektro | Premik montaže premakne vezavo, ure se ujemajo s kosi |
| 2 | Razbitje kosovnic + kontrola plana elektro, kupec montaža | Potrebe se ujemajo s `planirano_proizvodnja`, razlike so pojasnjene |
| 3 | Uporaba 3-4 tedne, popravki; prikaz obremenitve elektra na montaži | Planer zaupa kontroli |
| 4 | Predlogi zlaganja | Planer jih pretežno sprejme |
| 5 | Proizvodnja: operacije v postavitvah, dovoljene celice, veriga | Nalog porabi na celici samo ure svojih operacij |
| 6 | Proizvodnja: vezano delo in kontrola, kupca montaža in elektro | Enako kot 1 in 2 |

Fazi 1 in 2 sta neodvisni. Priporočen začetek je 1: je manjša in takoj pokaže prezasedenost elektra.

## 10. Odločitve (1. 12. 2026)

1. **Vezava**: izračunana iz plana montaže brez shranjene kopije. *Potrjeno.*
2. **Porazdelitev**: sorazmerno montažnim uram po dnevih. *Potrjeno.*
3. **Ločevanje vezava / zaloga**: pravilo iz poglavja 4 z ročno izjemo po šifri. *Potrjeno.*
4. **Normativi**: elektro normativi veljajo, morebitne napake se uredijo kasneje. Ožičenja (tudi 098) se delajo v podjetju. *Potrjeno, faza 0 odpade.*
5. **Rezerva**: nastavljivo, privzeto **5 delovnih dni** pred začetkom montaže. *Potrjeno (faza 2).*
6. **Minimalna zaloga**: plošče in ožičenja se v plan vstavijo **ročno**, ko ERP z e-pošto javi padec pod minimalno zalogo. Kontrola plana desno prepreči, da bi v planu manjkalo kaj potrebnega za proizvodnjo. *Potrjeno: minimum iz uvoza Material, v kontroli kot ločen filter (opozorilo, ne napaka).*
7. **Dan brez ljudi na elektru**: ure vezave gredo na ostale dni istega krovnega. Če takega dneva ni, opozorilo. *Potrjeno.*
8. **Potrebe**: nalogi na planu montaže z datumom plana, ostali odprti z datumom pričetka iz ERP ("ocena"). Predviden ne šteje, razen na planu. *Potrjeno.*
9. **Ožičenje pred ploščo**: 1 delovni dan, ločeno nastavljivo. *Potrjeno.*

**Minimalna zaloga v podatkih** (preverjeno 1. 12. 2026): je že v uvozu Material, `spl_material.min_zaloga` (ERP stolpec "minimalna zaloga"). Šifre z elektro normativom in brez montažnega:

| | 099 | 098 |
|---|---|---|
| Vseh / z minimumom | 132 / 52 | 7 / 7 |
| Zaloga pod minimumom | 34 | 6 |
| - od tega brez potrebe in brez naloga | 23 | 4 |
| Potreba, a brez minimuma | 5 | 0 |
| Nad minimumom, a zaloga ne pokrije potrebe | 2 (10206, 10263) | 0 |
| Zaloga + odprti nalogi ne pokrijejo potrebe | 1 (10202) | 2 (10020, 10022) |

Kaj to pomeni: vse tri šifre, ki danes res niso pokrite (099-10202, 098-10020, 098-10022), so tudi pod minimumom, zato bi jih e-pošta zajela. Pet šifer s potrebo brez minimuma danes pokriva zaloga, 10206 in 10263 pa odprta naloga, če se končata pravočasno. Pristop z minimalno zalogo je torej izvedljiv, s tremi vrzelmi:
1. **šum**: 27 od 40 šifer pod minimumom nima ne potrebe ne odprtega naloga (verjetno opuščene ali redke),
2. **brez opozorila**: pet šifer s potrebo minimuma nima (099-10156, 099-10296, 099-12101079, 099-12201079, 099-12301079),
3. **čas**: minimum ne pove, do kdaj mora biti plošča narejena. To pokaže kontrola plana desno.

## 11. Za nov pogovor

Datoteke: `src/lib/plan.ts` (postavitve, kosi, `razporedi`), `src/lib/kontrolaPlana.ts`, `src/components/zasedenost/DelovniPlan.tsx`, `src/components/zasedenost/KontrolaPlana.tsx`, `src/lib/kosovnice.ts` (`zgradiDrevo`), `src/lib/normativiOperacije.ts`, `src/lib/produktivnostPlana.ts`, `supabase/migrations/040_normativi_operacije.sql`. Zadnja migracija je 047.

Tabele: `fp_plan_postavitve`, `fp_plan_zaposleni`, `fp_zas_nalogi`, `spl_normativi`, `spl_kosovnice` (aktiven uvoz, starš = prejšnja vrstica z nivojem - 1), `spl_material`, `fp_doi_izdaje`, `fp_por_delo`, `fp_operacije`, `fp_normativi_operacije`. Pri tabelah z uvozi vedno filtriraj zadnji `uvoz_id`.

Id: oddelki P = 1, M = 2, E = 3, T = 4; celica Elektro montaža = 8, dodatno delo elektro = 14.

Faza 1: `src/lib/vezava.ts` (čisti izračun, test `tests/vezava.test.cjs`), `src/lib/vezavaPlana.ts`, `src/components/zasedenost/VezavaOkno.tsx`, migracija `047_elektro_izjeme.sql`.

Še ni narejeno v fazi 1: vezava v PDF / Word / Excel izpisih in na FIN:TV, pripis poročanega dela operacije 15 vezavi v Produktivnosti, obvestilo o premiku vezave.

Faza 2: `src/lib/potrebeElektro.ts` (čisti izračun, test `tests/potrebeElektro.test.cjs`), `src/lib/potrebeElektroPodatki.ts`, `src/components/zasedenost/PotrebeElektro.tsx`. Brez migracije: kosovnice odprtih nalogov (okoli 13.500 vrstic) se preberejo ob odprtju panela, v nasprotju s točko 16 poglavja 8. `spl_kosovnice.izdelek` je šifra RISP, ident je v vrstici z nivojem 1. Planirane montaže imajo pri zalogi prednost pred ocenami iz ERP. Kovinski deli 096 in 097 se ne štejejo. Rezervi in "Samo plan" sta nastavitev brskalnika.

Preverjanje s `planirano_proizvodnja` (1. 12. 2026, 29 šifer 098/099): 21 enakih, 6 razlika 1-2 kosa (10043, 10096, 10119, 10207, 10219, 32501000), nepojasnjeni 10205 (19 proti 27) in 10208 (0 proti 10). Razlika je vidna v podrobnostih šifre.

2. 12. 2026: rok ožičenja = rok plošče (krovni - 5) minus čas izdelave plošče (ure E / privzeti zaposleni × ure na dan) minus rezerva "Pred ploščo"; plošča na planu elektra uporabi svoj začetek. Rok plošče je najzgodnejši rok potrebe montaže, ki jo nalog plošče pokrije (dva prehoda izračuna). Šifre 098 se kupujejo (nikoli nimajo naloga, dvojniki 099 ga imajo) in se ne štejejo. Natančnejši rok po zaporedju peči na krovnem (prioritete odprem) ni narejen - uporabnik: "ne bi kompliciral".

Naslednje: faza 3 (uporaba 3-4 tedne, popravki). Montaže ne spreminjaj.

## 12. Vodilni oddelek in pravila pred / med / po (4. 12. 2026, koncept potrjen)

**Povod**: krovni 2472 ima samo 099-10334 (sestav elektronike: M 0,222 h, E 0) in 099-10337 (krmiljenje, ožičenje: P 0,104, M 0,112, E 1,542, T 0,242). Ker ima 10337 montažni normativ, ga privzeto pravilo šteje za vezavo, ki čaka na plan montaže, zato ga v plan elektra ni mogoče dati. Začasna rešitev je izjema "zaloga" za šifro.

**Koncept** (uporabnik: "koncept se mi zdi dober"): vsak nalog se ročno postavi **samo enkrat**, v plan **vodilnega oddelka**. Ostali oddelki dobijo ure izpeljane:

| Razmerje | Pomen | V drugem oddelku |
|---|---|---|
| **med** | dela se hkrati z vodilnim | enakomerno čez trajanje postavitve vodilnega (današnja vezava) |
| **po** | dela se po vodilnem (pakiranje, kontrola) | ocena; točen čas je odvisen od stanja, zato enako kot "med", zamaknjeno za 1 delovni dan |
| **pred** | mora biti narejeno pred vodilnim | krovni se pojavi v seznamu krovnih tega oddelka z **izračunanim rokom** = začetek vodilnega − rezerva (drugače obarvan); oddelek ga zloži ročno |

- **Vodilni oddelek** = oddelek z največ urami po normativu. Uporabnik potrdil: tudi če ima nalog najprej 0,2 h elektra in nato 2 h montaže, je vodilna montaža, elektro pa se izpelje (ali doda ročno).
- **Razmerje** privzeto po zaporedju P → E → M → T, popravki s pravili po klasifikaciji in izjemami po šifri (razširitev `fp_elektro_izjeme` na vse oddelke).
- **Proizvodnja**: v seznamu krovnih so samo nalogi, ki jih vodi proizvodnja (kovinski deli, vrata, tečaji, stranice, polizdelki). Končne peči se pojavijo šele, ko je krovni na planu montaže, z rokom začetek montaže − 3 do 5 dni (simuliran rok, ne ERP). Proizvodnja in montaža si delita isti nalog, plošče elektra pa imajo svoj nalog; obe poti se v seznamu obnašata enako.
- **Napa** (100, vodi P): razrez, krivljenje, varjenje, sestava v proizvodnji → elektro vezava (med, avtomatsko iz plana proizvodnje) → test → pakiranje spet v proizvodnji.

### Analiza poročanega dela (fp_por_delo, 2026)

Za vsak nalog: okno oddelka = od 10 % do 90 % poročanih ur (operacije v oddelke po `OPERACIJE_ODDELKA`). Drug oddelek je **pred**, če konča pred začetkom vodilnega, **po**, če začne po koncu vodilnega, sicer **med**. Vodilni po normativu.

| Klas. | Vodi | Oddelek | Nalogov | pred | med | po | Predlog pravila |
|---|---|---|---|---|---|---|---|
| 100 (peči) | M | E | 210 | 5 | 192 | 13 | **med** (potrjuje vezavo) |
| 100 (peči) | M | T | 214 | 4 | 163 | 47 | **med** (uporabnik: med; zaenkrat ignoriramo) |
| 100 (peči) | M | P | 218 | 121 | 94 | 3 | **pred** (glej opombo 1) |
| 100 (nape) | P | E | 30 | 1 | 17 | 12 | **med** |
| 100 (nape) | P | M | 47 | 0 | 24 | 23 | **preusmeri v P** (glej opombo 2) |
| 100 (nape) | P | T | 13 | 0 | 3 | 10 | **po** |
| 111 | M | E / P | 3 / 4 | | večinoma med | | kot peči |
| 099 | E | P | 51 | 22 | 24 | 5 | **pred** |
| 099 | E | M | 7 | 1 | 4 | 2 | **po** (uporabnik: pakiranje, kontrola) |
| 099 | E | T | 7 | 0 | 0 | 7 | **po** |
| 099 | M | P | 37 | 27 | 8 | 2 | **pred** |
| 099 | M | T | 11 | 0 | 2 | 9 | **po** |
| 099 | M | E | 5 | 1 | 0 | 4 | po (malo podatkov) |
| 099 | P | M / E / T | 46 / 13 / 6 | 0 | 11 / 4 / 0 | 35 / 9 / 6 | **po** |
| 097 | P | M | 56 | 0 | 42 | 14 | **med** (sestavljanje polizdelka) |

1. Pri pečeh je 1.972 h proizvodnje na končnem nalogu pred montažo, 742 h (27 %) med montažo in 8 h po njej. To so mali deli in zunanje stranice, ki jih uporabnik omenja. Rok "začetek montaže − rezerva" velja za ves del, kar je na varni strani.
2. **Preslikava operacij v oddelke ni enoznačna**: operacija 13 "Sestavljanje - splošno" in 20 "Pakiranje" štejeta v montažo, pri nalogih, ki jih vodi proizvodnja, pa ju dela proizvodnja (nape 956 h op. 13 in 34 h op. 20; 097 1.088 h op. 13; 099 545 h). Normativ nape je povprečno P 4,69, M 0,69, E 0,22, T 0,12 (216 šifer), torej ima napa 0,69 h "montaže", ki jo v resnici dela proizvodnja. Potrebna je vrsta pravila **preusmeri** (ure oddelka X se štejejo oddelku Y).

### Odprto

- Kako ločiti nape od peči v klasifikaciji 100: vodilni oddelek po urah ju že loči (peči M, nape P). Ali zadošča, ali je potrebna skupina?
- Rezerva proizvodnje pred montažo: 3 ali 5 delovnih dni (nastavljivo).
- Oblika tabele pravil: klasifikacija ali šifra, oddelek, vloga (vodilni / pred / med / po / preusmeri / ne planiraj).

Nadaljevanje (pravila, Montaža P, faze in izvedba): `docs/plan_pravila_oddelkov.md`.
