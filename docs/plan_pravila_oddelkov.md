# Delovni plan vseh oddelkov - vodilni oddelek in pravila pred / med / po

Stanje: koncept potrjen 4. 12. 2026, nič še ni zgrajeno. Nadaljevanje dela iz `docs/plan_elektro_proizvodnja.md` (faza 1 vezava, faza 2 kontrola plana, poglavje 12 analiza).

## 1. Problem

Normativ šifre ima ure za več oddelkov (P, M, E, T), plan pa je po oddelkih. Če bi vsak oddelek isti nalog postavljal po svojem normativu, bi se vsaka stvar v plan postavila 3-4 krat. Danes to rešuje samo vezava elektra pri pečeh.

Primer: krovni 2472 ima 099-10334 (sestav elektronike, vodi montaža) in 099-10337 (krmiljenje, ožičenje: P 0,104, M 0,112, E 1,542, T 0,242). Ker ima 10337 normativ montaže, ga elektro šteje za vezavo in ga ni mogoče postaviti v plan elektra. Začasno: izjema "zaloga" za 099-10337.

## 2. Koncept

Vsak nalog se ročno postavi **enkrat**, v plan **vodilnega oddelka**. Ostali oddelki dobijo ure izpeljane po razmerju do vodilnega.

| Razmerje | Pomen | Kaj vidi drug oddelek |
|---|---|---|
| **vodilni** | oddelek, v katerega plan se nalog postavi | nalog v seznamu krovnih, postavi se ročno (kot danes) |
| **pred** | mora biti narejeno pred vodilnim | nalog v seznamu krovnih z **informativnim rokom** = začetek vodilnega − rezerva, drugače obarvan; postavi se ročno; postavitev po roku = opozorilo, ne napaka |
| **med** | dela se hkrati z vodilnim | enakomerno razporejeno čez dneve postavitve vodilnega (današnja vezava) |
| **po** | dela se po vodilnem | vse ure na **prvi delovni dan po koncu** postavitve vodilnega |
| **ne planiraj** | ure se ne planirajo (zaenkrat testiranje) | nič |

Odločitve uporabnika:
1. **Vodilni** = oddelek z največ urami normativa. Tudi če ima nalog najprej 0,2 h elektra in nato 2 h montaže, vodi montaža, elektro se izpelje.
2. **Rok "pred"** je samo informativen. Če vodja postavi kasneje, je opozorilo.
3. **"Po"** gre takoj na naslednji delovni dan po koncu plana vodilnega.
4. Vrstni red: najprej pravila na elektru, potem plan proizvodnje.
5. Testiranje zaenkrat ignoriramo (ne planiraj).

## 3. Montaža P (sestavljanje v proizvodnji)

Proizvodnji manjka linija **Sestavljanje** (nape, podstavki, vozički). Normativov v ERP zaenkrat ne spreminjamo.

**Rešitev (predlog uporabnika, potrjeno kot smer)**: normativ dobi peti del **Montaža P** (`normativ_montaza_p`). Montaža nap, podstavkov in vozičkov gre v Montažo P in se planira na liniji Sestavljanje v proizvodnji. Montaža M ostane montaža peči.

**Moje mnenje**: dobro, ker je vidno v normativih, plan montaže teh ur ne vidi več, linija Sestavljanje pa dobi svoje ure ločeno od razreza, krivljenja in varjenja. Ena past: pri napah in podstavkih je **montaža v normativu že 0**, sestavljanje je skrito v normativu proizvodnje. Ure je treba torej **vzeti iz P**, ne samo prestaviti iz M.

Poročane ure 2026 (sestavljanje = operacije 13, 19, 20, 22, 24; delež od P + sestavljanje):

| Izdelek | Nalogov | P h | Sestavljanje h | E h | Delež sestavljanja | Normativ danes (povprečje) |
|---|---|---|---|---|---|---|
| Napa | 43 | 468 | 594 | 112 | **56 %** | P 4,15 · M 0 · E 0,40 (53 šifer) |
| Voziček | 8 | 474 | 130 | 0 | **22 %** | P 35,00 · M 5,00 (2 šifri) |
| Podstavek | 88 | 1.147 | 9 | 0 | **1 %** | P 4,51 · M 0 (123 šifer) |
| UNIKAT | 27 | 157 | 33 | 3 | 17 % | različno |
| PROTOTIP | 8 | 62 | 37 | 9 | 37 % | različno |

Predlog prvega vnosa (potrdi uporabnik):
- **Napa**: Montaža P = 56 % normativa P, P se zmanjša za isto. Skupni normativ ostane enak.
- **Voziček**: Montaža M (5,00) → Montaža P. Ali tudi del P (22 %)? Odprto.
- **Podstavek**: poročanega sestavljanja skoraj ni (verjetno je to varjenje). Odprto: ali podstavek sploh gre na linijo Sestavljanje?
- UNIKAT, PROTOTIP: ročno po potrebi.
- Prepoznava: po nazivu (Napa / Podstavek / Voziček) ali po družini. Odprto.

Posledica pri poročanem delu: operacije 13, 19, 20, 22, 24 na nalogih šifer z Montažo P se v Produktivnosti štejejo proizvodnji (`OPERACIJE_ODDELKA` v `src/lib/porocanoDelo.ts` je danes fiksno M).

## 4. Pravila

Privzeto: vodilni po največ urah (P, Montaža P, M, E; T ne šteje). Ostali oddelki po zaporedju procesa **P → Montaža P / M → E → T**: pred vodilnim = pred, za vodilnim = po. Pravila po skupini izdelkov to popravijo, izjeme po šifri imajo prednost pred vsem.

Osnovna pravila (iz analize poročanih ur, `docs/plan_elektro_proizvodnja.md` poglavje 12, in uporabnikovega opisa):

| Skupina | Vodilni | P | Montaža P | M | E | T | Podatki (nalogov: pred / med / po) |
|---|---|---|---|---|---|---|---|
| Peči 100/110/111 | M | pred | – | vodi | **med** (vezava) | ne planiraj (v praksi med) | P 121/94/3, E 5/192/13, T 4/163/47 |
| Nape | Montaža P | pred | vodi | – | **med** | ne planiraj (po) | E 1/17/12, T 0/3/10 |
| Vozički, podstavki | P ali Montaža P (po urah) | pred | po | – | – | – | malo podatkov |
| 099/098 elektro (plošče, ožičenja, krmiljenja) | E | pred | – | **po** | vodi | ne planiraj (po) | P 22/24/5, M 1/4/2, T 0/0/7 |
| 099 sestavi (vodi M, npr. elektronika) | M | pred | – | vodi | po | ne planiraj (po) | P 27/8/2, E 1/0/4, T 0/2/9 |
| 096/097/099 polizdelki (vodi P) | P | vodi | – | med / po | po | ne planiraj | 097 M 0/42/14, 099 M 0/11/35 |

Primer krovni 2472: 099-10337 vodi E (ročno na plan elektra), M 2,24 h gre na dan po koncu, P 2,08 h je potreba "pred" z rokom; 099-10334 vodi M (na plan montaže).

## 5. Plan faz

| Faza | Kaj | Pogoj |
|---|---|---|
| **A. Pravila** | tabela pravil + izračun vloge za vsak nalog (čista funkcija s testom) + urejanje pravil in izjem (razširjeno okno izjem elektra) | – |
| **B. Elektro na pravilih** | vezava = vloga "med"; "po" (npr. M za krmiljenje) in "pred" (P) iz pravil; seznam krovnih vsakega oddelka kaže samo naloge, ki jih ta oddelek vodi | A |
| **C. Montaža P** | stolpec v normativih, prvi vnos iz poglavja 3, linija Sestavljanje v proizvodnji, poročano delo v Produktivnosti | odgovori v poglavju 7 |
| **D. Plan proizvodnje** | seznam krovnih proizvodnje: lastni nalogi (P vodi) + krovni s plana montaže z informativnim rokom, drugače obarvani; opozorilo, če je postavitev po roku; izpeljane ure med / po | A, C |
| **E. Uporaba** | 2-3 tedne, popravki pravil po šifrah | D |

## 6. Izvedba (za naslednji pogovor)

**Migracija 053 `053_plan_pravila.sql`**
- `fp_plan_pravila`: `id`, `skupina` (koda skupine izdelkov, null = izjema po šifri), `ident` (null = pravilo skupine), `oddelek` (P, MP, M, E, T), `vloga` (vodilni / pred / med / po / ne_planiraj), `opomba`, `visible`, časovni žigi. Unikatno po (skupina, ident, oddelek).
- Prenos `fp_elektro_izjeme`: `vezava` → E med, `zaloga` → E vodilni. Stara tabela ostane, se ne bere več.
- `spl_normativi.normativ_montaza_p numeric not null default 0` (faza C).
- Skupine izdelkov: ali nov šifrant (`fp_plan_skupine`: koda, naziv, pogoj = predpona šifre + vzorec naziva) ali obstoječe družine. Odloči ob gradnji, odvisno od odgovora o prepoznavi.

**Koda**
- `src/lib/normativi.ts`: `ODDELKI_NORMATIVA` dobi `normativ_montaza_p`. To je **del normativa, ne oddelek**: pripada oddelku P, celici Sestavljanje. Previdno z `OddelekKoda`, ki se uporablja za `fp_oddelki.koda`: verjetno ločen tip `DelNormativa` (P, MP, M, E, T) in preslikava del → oddelek. `vsotaDelov` mora šteti 5 delov (sicer opozorilo "vsota se ne ujema").
- Nov `src/lib/pravilaPlana.ts` (čisti izračun, test `tests/pravilaPlana.test.cjs`): `vlogeNaloga(ident, normativ, skupina, pravila) → Map<del, vloga>` in `vodilni(...)`.
- `src/lib/vezava.ts`: `vrstaElektro` zamenja klic `vlogeNaloga`; `izracunajVezavo` posplošiti na "izpeljane ure" za poljuben oddelek (med = obstoječa logika, po = prvi delovni dan po zadnjem dnevu postavitve).
- `src/lib/vezavaPlana.ts`, `src/lib/plan.ts` (`zdruziKrovne`): seznam krovnih filtrira po vlogi (vodilni + pred), "pred" dobi izračunan rok.
- `src/lib/potrebeElektro.ts:193`: danes `normativ_montaza > 0` pomeni vezavo, preveri ob prehodu.
- `src/lib/porocanoDelo.ts` `OPERACIJE_ODDELKA`: operacije sestavljanja na šifrah z Montažo P → P.
- `src/components/zasedenost/DelovniPlan.tsx`: izpeljane ure prikazati kot trak (kot vezavo) na vseh oddelkih, ne samo na elektru; okno pravil namesto okna izjem elektra.
- Zasedenost po tednih (`src/lib/zasedenost.ts` `izracunajNaloge`): Montaža P šteje v P.
- Po vsakem popravku: `npm run lokalno`, changelog, `app_instructions` (Standardne komponente) po potrebi.

## 7. Odprta vprašanja

1. **Prepoznava nap, podstavkov, vozičkov**: po nazivu, po družini, ali ročni seznam šifer?
2. **Prvi vnos Montaže P**: napa 56 % normativa P, voziček M 5,00 (in del P?), podstavek? Ali normativ določi vodja ročno?
3. **Podstavki**: poročanega sestavljanja je 1 %. Gredo na linijo Sestavljanje ali ostanejo varjenje?
4. **Rezerva "pred"** za proizvodnjo: privzeto 5 delovnih dni (kot plošče) ali 3? Nastavljivo.
5. **"Po" na en dan**: če ur "po" (npr. pakiranje 20 krmiljenj) presega kapaciteto dneva, ali se prelije v naslednje dni ali samo opozori?
6. **Linija Sestavljanje**: ena celica ali več (nape / podstavki)? Privzeto zaposlenih?
