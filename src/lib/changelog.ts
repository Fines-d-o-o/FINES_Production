// Zgodovina verzij - prikazana v "i" popupu (desni zgornji kot).
// Pravilo: male spremembe 1.01 -> 1.02, večje spremembe / nova funkcija / podstran -> 2.01.

export type ChangelogEntry = {
  verzija: string;
  datum: string;
  spremembe: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    verzija: "51.06",
    datum: "5. 12. 2026",
    spremembe: [
      "Dobavni rok: klik na vrstico polizdelka (096 / 097 / 099) pokaže »Gibanje po datumih« - zaloga danes, kaj pride (odprta naročila, nalogi za izdelavo) in kateri odprti nalogi ga porabijo (ocena po kosovnici: razpisano × na kos − že izdano), s stanjem po vsakem dogodku. Zgoraj povzetek »na zalogi + pride − porabijo = ostane« in datum, ko bi zmanjkalo.",
      "Opozorilo, če se ocena porabe po kosovnici razlikuje od ERP »Planirana količina (proizvodnja)«, in če ima ident hkrati naročilo in nalog za izdelavo (kooperacija - lahko isti kosi).",
      "Pojasnilo nad tabelo: izračun velja za dodatno naročilo; pri prestavljanju kosa z obstoječega naloga glej Gibanje. Namig pri Prosto pove, da prihodi niso prišteti.",
    ],
  },
  {
    verzija: "51.05",
    datum: "5. 12. 2026",
    spremembe: [
      "Kontrola plana (montaža in ostali oddelki) ima enake statuse kot kontrola elektra: postavka, ki je na planu, a se plan konča po roku (odprema - zamik), ni več zelena kljukica, ampak rdeča ura »prepozno na planu«. Nalog, ki ni na planu, ima rumen trikotnik namesto praznega kvadratka.",
      "Vrstice so vedno razvrščene najprej po resnosti (manjka → prepozno → ni na planu → delno → DN → na planu), nato po datumu odpreme - kar je treba vnesti ali popraviti, je na vrhu.",
    ],
  },
  {
    verzija: "51.04",
    datum: "4. 12. 2026",
    spremembe: [
      "Prijava v dveh korakih: najprej samo e-mail in »Naprej« (preveri, ali uporabnik obstaja), nato samo geslo; e-mail je zgoraj z gumbom »Zamenjaj«. »Pozabljeno geslo« pošlje povezavo na vpisani e-mail.",
      "Novo prijavno okno, enako v vseh Fines aplikacijah: 3D logotipi aplikacij, širok in nizek trak vseh 5 aplikacij (črta pod aplikacijo, ki je v vrtiljaku, se polni s časovnikom) in pod njim vrtiljak čez celo širino (fotografija, opis, »Odpri«; premika se samo s časovnikom in puščicama levo / desno - miška ga ne premika).",
      "Prijavno okno se ne pomika in je večje, banner (vrtiljak) je nižji - približno tretjina zaslona, največ 300 px. Kontrolne točke in Navodila sta v traku in vrtiljaku klikljivi.",
      "Povezava za novo geslo odpre okno »Novo geslo« (vsaj 8 znakov), nato aplikacijo. Okno »Ni dostopa do aplikacije« je v istem okvirju.",
    ],
  },
  {
    verzija: "51.03",
    datum: "4. 12. 2026",
    spremembe: [
      "Dostop najprej preveri FinOS: kdor v FinOS nima vklopljene aplikacije Production (zaposleni → Dostopi ali servisni račun), po prijavi vidi samo okno »Ni dostopa do aplikacije« z Izhodom - brez menija in strani, ne glede na dostope v Podatki → Nastavitve. Prej je meni ostal odprt in strani so delovale.",
      "Šele z vklopljeno aplikacijo veljajo dostopi po straneh. Enako v bazi: dostop do strani velja samo z vklopljeno aplikacijo (FinOS migracija 036).",
    ],
  },
  {
    verzija: "51.02",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - nova kartica »Napredek popravkov« desno zgoraj (ob »Podatki iz ERP«): koliko kosovnic ima ugotovitve, sprememba v zadnjih 7 dneh (zeleno = manj) in mini graf zadnjih 30 dni. Številka je vedno s privzetimi filtri (aktivne kosovnice, privzeta pravila, brez »Ni napaka«) in ne sledi filtrom na strani - tako je primerljiva iz dneva v dan.",
      "Klik odpre okno z grafom po dnevih (kosovnice z ugotovitvami in kosovnice z napakami; 30 dni, 90 dni ali vse), statistiko (delež aktivnih kosovnic, sprememba v obdobju, odpravljene / nove kosovnice, »Ni napaka« označene) in tabelo po skupinah (Struktura, Količine ...) - začetek obdobja proti danes.",
      "Posnetek dneva zapiše stran sama, ko so naloženi vsi podatki (kosovnice, izdaje, »Ni napaka«, pravila razvoja); zadnje odprtje dneva velja. Dan, ko analize nihče ne odpre, nima točke. Tooltip točke pove uvoz kosovnic in verzijo analize - nova verzija lahko premakne število brez popravkov. Potrebna migracija 051_razvoj_napredek.sql.",
    ],
  },
  {
    verzija: "51.01",
    datum: "3. 12. 2026",
    spremembe: [
      "Pozabljeno geslo: na prijavnem oknu povezava »Pozabljeno geslo?« - vpišeš e-mail in »Pošlji povezavo« pošlje e-mail s povezavo za novo geslo. Povezava odpre to aplikacijo z oknom »Novo geslo« (vpis dvakrat, vsaj 8 znakov); po »Shrani geslo« si prijavljen. Novo geslo velja za vse Fines aplikacije (skupna prijava).",
      "Potekla ali že uporabljena povezava pokaže opozorilo na prijavnem oknu - zahtevaš novo. Sporočilo po pošiljanju je enako ne glede na to, ali račun obstaja.",
    ],
  },
  {
    verzija: "50.10",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - primerjava s sorodnimi upošteva tudi podsestave: pravila »Količina drugačna od sorodnih«, »Manjka komponenta« in »Drugače od sorodnih z isto oznako« javijo napako samo, če razlika obstaja tudi v celem drevesu (s ploščami, osnovami ...). Prej se je primerjal samo neposredni nivo - npr. 100-603.1007 ima 2 ventilatorja 005-10022 neposredno, sorodne 1, a vse imajo še enega v plošči 099-10110 (100-603.1009 je kazala »nima«, čeprav ga ima). Izpadlo je 17 takšnih ugotovitev.",
      "»Katere so sorodne?«: stolpec »Neposredno« (po tem primerja pravilo) in nov stolpec »S podsestavi« (skupaj v celem drevesu). »nima« pomeni, da komponente ni nikjer; »—« pomeni, da je ni na tem nivoju, je pa v podsestavu.",
    ],
  },
  {
    verzija: "50.09",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - »Popravi povsod«: pod ugotovitvijo, kjer je jasno, kakšna bi morala biti kosovnica (količina od sorodnih ali sorodnih z isto oznako, manjkajoča komponenta, potrjena poraba, del za drug model, neaktivna komponenta), gumb odpre okno s popravkom (npr. 003-10016 mora biti 2×) in obsegom: klasifikat, oznake iz naziva (REFRESH, PA ...), osnovna šifra, samo aktivne. Takoj pokaže VSE kosovnice v obsegu - popraviti, ustreza ali preveri (del iste vrste, v podsestavu) - tudi tiste, ki jih analiza sama ni našla.",
      "Privzeti obseg je ozek: oznake, ki razložijo ugotovitev (npr. vse PA Refresh), sicer različice iste osnovne šifre (100-601.*); neaktivna komponenta ne sme biti nikjer. Široko pravilo (več kot 20 popravkov ali obseg samo po klasifikatu) je treba pred shranjevanjem izrecno potrditi - sorodne so dokaz samo za podobne kosovnice. Predlog je samo pri celih količinah (kosi); pri porabi samo, ko je material v enem sestavu.",
      "Seznam popravkov za ERP (Excel): kosovnica, komponenta, zdaj → novo, sprememba (dodaj, spremeni količino, odstrani, zamenjaj z).",
      "Shrani kot pravilo razvoja (z razlogom): pravilo se preverja ob vsakem uvozu na vseh kosovnicah v obsegu in na osnutkih v Generiranju (obseg po osnovni šifri pri novi šifri ne velja). Kršitve so v novi kartici »Pravila razvoja«; ugotovitve analize o tej komponenti v teh kosovnicah se ne prikazujejo več - o njih je odločilo pravilo. Nov zavihek »Pravila razvoja«: seznam pravil s številom kosovnic za popravek, skupni seznam popravkov za ERP in izklop pravila. Potrebna migracija 050_razvoj_pravila.sql.",
    ],
  },
  {
    verzija: "50.08",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - novo pravilo »Drugače od sorodnih z isto oznako«: primerja kosovnico s sorodnimi, ki imajo isto oznako v nazivu (Refresh, PA, WT, E1 ...). Prej je pravilo količin gledalo samo večino vseh sorodnih - npr. 100-601.1012 FB5-S CL L PA Refresh ima 1 o-ring 003-10016, večina sorodnih FB5 tudi 1, zato napaka ni bila vidna; vse sorodne Refresh pa imajo 2.",
      "Primerjava v oknu (Primerjaj s sorodnimi): matrika zapolni višino okna do noge, zato je vodoravni drsnik vedno viden - prej je bil na dnu matrike pod robom okna. Primerjava (v oknu in na zavihku) ima iskanje »Komponenta« po šifri, nazivu ali RISP in Ponastavi filtre; če so zadetki skriti, ker so povsod enaki, to pove.",
      "Sorodne kosovnice so samo istega klasifikata: peč 100 se primerja samo s pečmi 100 (prej tudi z osnovo 099, kar ni primerljivo), osnova z osnovami; unikati in prototipi (110, 111) tudi s 100. Velja za pravila »sorodni«, »Primerjaj s sorodnimi« in matriko. Zavihek Primerjava primerja zadetke iskanja enega klasifikata (100, če sta vsaj dva) in pove, koliko zadetkov drugih klasifikatov ni zraven.",
      "Pogoji: vsaj 3 sorodne z oznako imajo vse enako količino (ali komponento, ki je tu ni), med sorodnimi brez oznake jih ima toliko največ četrtina; samo cele količine, številke niso oznake. Kjer bi z isto oznako odstopale več kot 2 komponenti, gre za drug model ali velikost (FB10 proti FB5) in se ne javi. V »Katere so sorodne?« so sorodne z oznako označene.",
    ],
  },
  {
    verzija: "50.07",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - nova kartica »Spremljevalci«: aplikacija se iz kosovnic sestavov sama nauči delov, ki so vedno v paru (uvodnica + matica uvodnice, podložka zobata M8 + matica M8, LED trak + ALU profil, motor + semering + ohišje semeringa, osnova + embalaža ...). Par velja samo, če je količina vezana: drugi del je ob prvem v vsaj 90 % sestavov, vedno v istem razmerju, pri vsaj 3 različnih količinah in v vsaj 5 različnih sestavih - naključni pari (vse, kar je v isti družini peči) tega ne izpolnijo.",
      "»Manjka spremljevalec«: kosovnica ima prvi del, drugega pa nima - niti v podsestavu, niti v nadrejenem sestavu (npr. navarilni vijak v zvarjencu, matica v sestavu nad njim), niti dela iste vrste. »Spremljevalec v drugi količini«: oba dela, a v drugem razmerju (samo pri kosih, ne pri metrih). »Kje sta skupaj?« pokaže vse sestave s parom in količini obeh.",
      "Generiranje kosovnic - Kontrola preveri spremljevalce tudi na novi kosovnici (dodaš motor, manjka semering).",
    ],
  },
  {
    verzija: "50.06",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - navigacija: kosovnica, njeni sestavi, sorodne in primerjava s sorodnimi se odpirajo v ISTEM oknu kot pot (na vrhu drobtine: seznam → kosovnica → sestav / primerjava; klik na člen te vrne tja), v nogi »Nazaj na …« in Zapri. Primerjava s sorodnimi ne preskoči več na zavihek Primerjava - zavihek pod oknom ostane, kjer si bil.",
      "Kje sem ostal: zadnja odprta kosovnica (in ugotovitev) je v seznamih Po kosovnicah, Vse ugotovitve in Plan popravkov poudarjena, ogledane imajo oko pred šifro; po zaprtju okna se seznam pomakne do nje. Zavihki ob menjavi ohranijo razvrstitev, razprte vrstice in mesto na strani.",
      "Klik na ugotovitev v »Vse ugotovitve« odpre kosovnico s to ugotovitvijo poudarjeno in razprto. Zavihek Primerjava na vrhu jasno pove, kaj primerja (iskanje, filtri, samo končni izdelki).",
      "Drevo kosovnice v oknu ima iskanje »Poišči komponento«: zadetki so rumeni, sestavi z zadetki se razprejo, ▲▼ premika med zadetki (kot pri Primerjavi kosovnic).",
      "Generiranje kosovnic: »pokaži v drevesu« (iz Poti, Sprememb, Novih identov, Kontrole) na zavihku Kosovnica pokaže »Prišel si iz … - Nazaj«; zavihki ohranijo stanje.",
      "Vsa aplikacija: Esc zapre samo zgornje okno (prej je Esc v oknu nad oknom zaprl obe, npr. »Ni napaka« in kosovnico).",
    ],
  },
  {
    verzija: "50.05",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - »Ni napaka«: pod opisom vsake ugotovitve je gumb, s katerim ugotovitev, ki si jo preveril in je pravilna (npr. del za HV-B se res uporablja v HV-C), označiš z opombo - za to kosovnico ali povsod, kjer je ta komponenta. Takšna se ne prikazuje več v karticah, tabelah, planu popravkov in izvozu.",
      "Nov filter »Ugotovitve«: Odprte (privzeto) / Ni napaka / Vse. Pri označenih je vidno, kdo in zakaj, in gumb Razveljavi.",
      "Dejanja pod ugotovitvijo (»Ni napaka«, »Razveljavi«, »Katere so sorodne?« / »Kateri nalogi?«) so pravi gumbi (manjši, 32 px), ne več obarvan tekst.",
    ],
  },
  {
    verzija: "50.04",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic - nova kartica »Poraba v proizvodnji«: kosovnica se primerja z dejansko porabo na zaključenih nalogih (vir Izdaje v proizvodnjo: planirano iz kosovnice ob odprtju naloga proti dejansko izdanemu).",
      "Napaka (»Doizdano v proizvodnji« / »Izdano manj kot v kosovnici«) samo za material v kosih, ko je na VSEH (vsaj 2) nalogih artikla na kos izdelka enaka razlika v celih kosih (npr. napa 100-581.1001: vedno 4 uvodnice namesto 3). Metri cevi, pločevina, različne razlike po nalogih ali odstopanje samo na delu nalogov so »Preveri porabo« (namig) - lahko kosovnica, lahko beleženje izdaj.",
      "»Kateri nalogi?« pod ugotovitvijo odpre seznam nalogov s planirano, porabljeno količino in razliko. Ugotovitve, kjer kosovnica zdaj že ustreza dejanski porabi, se ne prikažejo. Odstopanje na enem samem nalogu je pravilo »Odstopanje porabe (posamezno)«, privzeto izklopljeno. Zgodovina izdaj se hrani od 27. 11. 2026 in raste z vsakim uvozom.",
    ],
  },
  {
    verzija: "50.03",
    datum: "3. 12. 2026",
    spremembe: [
      "Analiza kosovnic: kartice Struktura / Količine / Status identov / Odstopanje od sorodnih so privzeto vklopljene, klik skrije njihove ugotovitve (prej je bilo brez izbrane kartice prikazano vse). Enako Plan popravkov: kartice rokov so vklopljene, »Še ni na planu« privzeto izklopljena, dodan Ponastavi filtre.",
      "Analiza - Primerjava: matrika ima lasten drsnik, visok kot zaslon (vidna oba robova), in gumb Cel zaslon (Esc zapre). Komponenta ostane ob drsenju v desno vidna s šifro in nazivom; nazivi kosovnic so v glavi stolpcev (z »odpri«) in ostanejo vidni ob drsenju navzdol.",
      "Analiza - iskanje kosovnic: število v iskanju se ujema s celim številom v nazivu (»HTB 5 NEW« najde HTB-5 in OC-B-05HTB, ne pa OC-B-10-HTB ali šifre, ki vsebuje 5). Primerjava iz iskanja primerja samo končne izdelke, če so med zadetki.",
    ],
  },
  {
    verzija: "50.02",
    datum: "3. 12. 2026",
    spremembe: [
      "Generiranje kosovnic - nov zavihek »Pot do izdelka«: aplikacija primerja naziv novega izdelka s predlogo (npr. HTB-5 NEW → HTB-5 NEW WT = +WT) in za vsako oznako predlaga, kaj spremeniti v kosovnici. Znanje se nauči iz obstoječih kosovnic: izdelki, ki se v nazivu razlikujejo samo po tej oznaki (npr. FBM-60S → FBM-60S WT), pokažejo recept opcije (WT = + Črpalka vlaženja iz rezervoarja vode, 4 od 5 parov). Pari, ki recepta nimajo, so prikazani - pogosto napaka v kosovnici.",
      "Pot do izdelka: vprašalnik opcij iz kataloga opcijske opreme (identi OP-…: WT, L, UP1, CL, E1 ...) - klik doda oznako; koraki z izbiro in podporo (koliko parov), »Uporabi izbrane korake«; del, naučen na drugem modelu (npr. OC-A v peči OC-B), ponudi del za pravi model, nov ident (kopija) ali uporabo kot je; značilnosti oznake (kaj imajo izdelki z oznako pogosto, drugi redko) in iskanje po funkciji (npr. »rezervoar vode«) za povsem nove stvari. Pri predlogah je vidna razlika v nazivu (+WT, −E1).",
      "Analiza kosovnic: iskanje in nova filtra Vrsta izdelka, Model, Družina (iz šifranta, različice dobijo podatek iz osnovne šifre) prikažejo vse najdene kosovnice - tudi brez ugotovitev; ugotovitve v njihovih sestavih (vrata, plošča elektro ...) so v stolpcu »V sestavih« in se razprejo pod izdelkom. Prej so bili sestavi prikazani kot samostojni zadetki, izdelek brez ugotovitev pa ni bil viden.",
      "Analiza: pri »Količina drugačna od sorodnih« in »Manjka glede na sorodne« gumb »Katere so sorodne?« pokaže vse sorodne kosovnice s količino komponente, podobnostjo in besedami v nazivu, ki jih ta kosovnica nima (pogosto razložijo razliko, npr. 10HTB proti 05HTB), z gumbom za primerjavo v matriki; v izvozu so sorodne s količinami.",
      "Analiza - nov pogled »Plan popravkov«: kosovnice z ugotovitvami v nalogih, ki so na delovnem planu (proizvodnja, montaža, elektro montaža, testiranje), z rokom = prvi začetek naloga na planu. Kartice Že v delu / Ta teden / Naslednji teden / Kasneje / Še ni na planu, razvrstitev po kosovnicah ali po krovnih nalogih, izvoz v Excel.",
    ],
  },
  {
    verzija: "50.01",
    datum: "3. 12. 2026",
    spremembe: [
      "Nov modul RAZVOJ → Kosovnice z dvema stranema: Analiza kosovnic in Generiranje kosovnic.",
      "Analiza kosovnic: pregleda vse kosovnice iz ERP in predlaga verjetne napake - sestav brez kosovnice, podvojena postavka, postavka brez proizvodne šifre, neaktivna ali nepotrjena komponenta v aktivnem sestavu, del za drug model (npr. OC-A v OC-B), količina 0, premalo / preveč materiala za razrez (l=... v nazivu), manjkajoča komponenta in drugačna količina glede na sorodne kosovnice (podobna sestava). Vsaka ugotovitev pove, zakaj je bila najdena; sestav, uporabljen v več izdelkih, je javljen enkrat (»v izdelkih: N«).",
      "Analiza: iskanje kosovnic (npr. »podstavek FD-86«) z obsegom »z vsemi sestavi«, kartice po skupinah, filtri resnost / pravila / klasifikat / status, pogledi Po kosovnicah, Vse ugotovitve in Primerjava (matrika komponente × izbrane kosovnice, rdeče manjka, rumeno drugačna količina, tudi razvito do kosov). Klik na kosovnico odpre ugotovitve, drevo z oznakami, sorodne kosovnice in kje je uporabljena. Izvoz v Excel.",
      "Generiranje kosovnic: nov izdelek iz podobnega - predlogi predloge po nazivu, kopija celotne kosovnice, urejanje v drevesu (zamenjaj, dodaj, odstrani / vrni, količina), »Najdi in zamenjaj« v nazivih (npr. 400V/3N → 230V/1N poišče obstoječe idente ali označi nove). Ko se spremeni skupni sestav, ga aplikacija sama označi za nov ident (NOV-n) - ali po izbiri »spremeni obstoječega« z opozorilom, na koliko izdelkov vpliva; ponudi tudi obstoječ sestav z enakimi komponentami.",
      "Generiranje: zavihki Spremembe za ERP (kaj spremeniti po kopiranju predloge, po sestavih), Novi identi (kopija od, preimenovanje, opozorilo na enak naziv) in Kontrola (pravila iz Analize na novi kosovnici). Izvoz v Excel v enaki obliki kot izvoz Kosovnice.xlsx iz ERP + listi sprememb, novih identov in kontrole; kosovnica, urejena v Excelu, se uvozi nazaj. Osnutki se shranijo v bazo (skripta 048) in sproti v brskalnik.",
    ],
  },
  {
    verzija: "49.02",
    datum: "3. 12. 2026",
    spremembe: [
      "Dobavni rok: filtri tabele (Iskanje, Material, Ne štej materiala, Ponastavi, Izvoz) so v kartici s kosovnico, tik nad tabelo. Zgoraj ostaneta samo izdelek in število kosov.",
      "Dobavni rok: značke stanja v povzetku (Na zalogi, Pride pravočasno, Potrebna proizvodnja, Ni naročeno ...) so filtri - klik pokaže v tabeli samo ta stanja, več izbir hkrati.",
      "Dobavni rok: tabela »Material je rezerviran za plan« je privzeto zložena v eno vrstico; razpre se s klikom nanjo ali na značko Rezervirano za plan.",
    ],
  },
  {
    verzija: "49.01",
    datum: "3. 12. 2026",
    spremembe: [
      "Pripravljenost materiala → Dobavni rok: polizdelki (096 / 097 / 099) se izdelajo v proizvodnji, zato namesto »Ni naročeno« pišejo »Potrebna proizvodnja«. Isti izraz velja v zavihkih Po nalogih in Po materialu ter v izvozih.",
      "Dobavni rok: prosta zaloga polizdelka upošteva tudi ERP »Planirana količina (proizvodnja)« - material na vseh odprtih nalogih, tudi tistih, ki niso v planu (npr. 097-10446: zaloga 30, na nalogih 13, prosto 17).",
      "Dobavni rok: nov stolpec Proizvodnja - odprti delovni nalogi za polizdelek (nalog, krovni, še izdelati, status, začetek v planu ali »ni v planu«) oz. »na krovnem nalogu«, če polizdelek nima svojega naloga. Klik na vrstico pokaže vse naloge in rok ERP.",
      "Dobavni rok: iskanje po kosovnici in filter Material (Vse / Kovinski deli 096 · 097 / Sestavi 099 / Kupljen material) - ob filtriranju se kosovnica pokaže kot seznam po identih (isti ident iz več sestavov seštet). Izvoz sledi prikazu.",
      "Dobavni rok: gumb Ponastavi filtre. Filtri »Ne štej …« pri praznem izboru pišejo »Nobena - štejem vse« namesto zavajajočega »Vse«.",
    ],
  },
  {
    verzija: "48.01",
    datum: "2. 12. 2026",
    spremembe: [
      "Predelava: vsaka potreba ima ukrep po klasifikaciji - do 095 in 098 iz skladišča (naroči, če manjka), 096/097/099 proizvodni nalog, če ni na zalogi. Pod polizdelkom za PN so material in deli zanj. Sestav, ki ostane, nima PN - zamenjajo se samo deli pod njim.",
      "Predelava: drobna kljukica pri vsaki potrebi - odkljukaj, česar ne potrebuješ (velja za vse pod vrstico), dvojni klik = samo ta v sestavu. Istovrsten del iz obstoječega izdelka (npr. staro steklo vrat) potem samodejno ostane v izdelku in se ne vrača; ko v sestavu kaj odkljukaš, se iz starega sestava vrnejo samo pari še potrebnih delov (npr. samo barvan ročaj). V »Odmontiraj in vrni« se da popraviti s kljukico ali dvojnim klikom. Izbira se ne shrani.",
      "Predelava → Odmontiraj in vrni: nedotaknjen sestav (npr. črpalka vlaženja) ima pod sabo svoje dele. Drobna izbira »Cel | Po delih«: cel se vrne kot en ident (deli sivo »V sestavu«), po delih se vrne vsak del posebej. Hierarhija je tudi v Excelu.",
      "Predelava: Izvoz ima izbiro »PDF za proizvodnjo« in »Excel (.xlsx)« za prikazano smer. PDF (dokument za delovni nalog predelave) ima samo 1 Potrebujem z ukrepom, 2 Odmontiraj in vrni ter 3 Pošlji na barvanje (če je). Novo polje »Delovni nalog« (številka naloga ali kratek tekst) se izpiše na PDF in Excel. Polje »Komentar« pod tabelami: na PDF je komentar vedno zadnji razdelek (vpisano besedilo + prazne črte za ročni vpis), v Excelu na koncu lista »Za izpis«.",
      "Predelava: oblikovan Excel za tisk - prvi list »Za izpis« (proizvodni nalogi, barvanje, izdaja iz skladišča, naroči, odmontiraj in vrni, kar ostane po presoji), barve ukrepov, zamiki hierarhije, ležeče A4 na širino strani, številke strani.",
    ],
  },
  {
    verzija: "47.01",
    datum: "2. 12. 2026",
    spremembe: [
      "Primerjava kosovnic → Predelava: nova tabela »Odmontiraj in vrni« pokaže, kaj od obstoječe peči ostane (npr. črpalka vlaženja pri predelavi WT v izvedbo brez WT). Nedotaknjen sestav se vrne kot celota, razstavljen je razvit do delov, ki ostanejo. Skupni deli prekrivnih opcij se še vedno prenesejo, manjkajoče se nabere.",
      "Predelava: barvani kosi (097 »- barvanje« v kosovnici) se zaznajo samodejno. Iz nebarvane v barvano izvedbo se obstoječi kos pošlje na barvanje (tabela »Pošlji na barvanje«) namesto novega; iz barvane v nebarvano ali drugo barvo se naroči nov kos, barvan gre na vračilo (prebarvanje ni dovoljeno).",
      "Predelava: podstavki in izdelki, katerih barvana izvedba vsebuje samo nebarvano (npr. nape UP), se barvajo kot cel izdelek - nebarvan gre cel na barvanje, barvanega se ne uporabi za drugo izvedbo.",
      "Predelava: opozorilo, če je kosovnica v ERP očitno nepopolna ali če se izvedbi razlikujeta po barvi (UP1/UP2), kosovnici pa barvanja ne vsebujeta. Excel ima nova lista Za barvanje in Odmontiraj in vrni.",
    ],
  },
  {
    verzija: "46.02",
    datum: "2. 12. 2026",
    spremembe: [
      "Kontrola elektro: rok ožičenja za ploščo, ki ni na planu elektra, je rok plošče (začetek krovnega - 5 dni) minus čas izdelave plošče (ure elektra / privzeta dnevna kapaciteta) in rezerva »Pred ploščo«. Podrobnosti šifre kažejo, iz česa je rok izračunan.",
      "Kontrola elektro: šifre 098 (ožičenja in dodatki, ki se kupujejo) se ne štejejo več, razen z izjemo »na zalogo«.",
    ],
  },
  {
    verzija: "46.01",
    datum: "1. 12. 2026",
    spremembe: [
      "Delovni plan → Elektro montaža: kontrola plana desno kaže plošče in ožičenja, ki jih potrebuje montaža (odprti nalogi × kosovnica − že izdano). Kljukica je samo, če je pokrito z zalogo ali pravočasno na planu elektra; sicer: manjka nalog, prepozno ali ni na planu. Rezervi (5 delovnih dni pred montažo, 1 pred ploščo) sta nastavljivi v panelu. Naročila kupcev ostanejo pod preklopnikom »Naročila«.",
      "Kontrola elektro: nalogi na planu montaže imajo datum plana, ostali datum iz ERP (»ocena«, filter »Samo plan« jih skrije). Filter »Pod minimumom« kaže šifre pod minimalno zalogo iz uvoza Material. Klik na šifro pokaže, kdo jo potrebuje, pokritje, odprte naloge in razliko do ERP.",
      "Klik na vezavo dneva odpre samo ta dan: kapaciteta, vezava po krovnih in nalogih ter delo na zalogo. Pregled vseh prikazanih tednov ima eno vrstico na krovni.",
      "Vezava ne pade več na dni, ko na elektru ni vpisanih ljudi: ure gredo na ostale dni istega krovnega (upošteva tudi neshranjene zaposlene). Če takega dneva ni, se pokaže opozorilo.",
    ],
  },
  {
    verzija: "45.01",
    datum: "1. 12. 2026",
    spremembe: [
      "Delovni plan → Elektro montaža: vezava se izračuna iz shranjenega plana montaže (planirani kosi × normativ elektro, po dnevih v razmerju montažnih ur). Prikazana je kot zaklenjen črtkan pas na celici in zasede kapaciteto; ročne postavitve (plošče, ožičenja) dobijo preostanek dneva. Premik montaže premakne vezavo.",
      "Klik na vezavo odpre razčlenitev po krovnih, naloge z vezavo, ki niso na planu montaže, in izjeme po šifrah (vezava / na zalogo). Seznam krovnih na elektru kaže samo delo na zalogo. Za shranjevanje izjem je potrebna migracija 047_elektro_izjeme.sql.",
    ],
  },
  {
    verzija: "44.03",
    datum: "30. 11. 2026",
    spremembe: [
      "Vijačni material na telefonu: eno široko iskalno polje »Šifra ali naziv« (vidna je cela šifra) in gumb lokacije, ki odpre velike gumbe. Število do 3 mest išče v nazivu ter na začetku in koncu šifre, daljše kjerkoli; šifro lahko vpišeš tudi brez vezaja. Najdeno besedilo je označeno oranžno.",
      "Vijačni material na telefonu: × v iskalnem polju je večji in ločen s črto; po brisanju se za 5 sekund ponudi »Razveljavi«.",
    ],
  },
  {
    verzija: "44.02",
    datum: "30. 11. 2026",
    spremembe: [
      "Dostop uporabnikov: siv gumb za osvežitev nad tabelo doda nove uporabnike iz Authentication (brez dostopa), tako da jim strani dodeliš že pred prvo prijavo. Potrebna migracija 046_sync_uporabnikov.sql.",
      "Vse široke tabele: ob drsenju v desno ostane referenčni stolpec (uporabnik, ident, nalog, naročilo ...) viden na levem robu.",
      "Dostop uporabnikov: gumb »Označi vse / Odznači vse« v glavi vsake skupine strani in za vse skupine; velja za prikazane uporabnike (glej iskanje), shrani se s »Shrani dostop«.",
    ],
  },
  {
    verzija: "44.01",
    datum: "30. 11. 2026",
    spremembe: [
      "Pripravljenost materiala: nov zavihek »Dobavni rok«. Izbereš izdelek (ident ali naziv) in število kosov, naloži se kosovnica kot drevo s statusom materiala: prosta zaloga, proste dobave (naročilo, rok), ni naročeno. Sestav (polizdelek) najprej pokrije prosta zaloga, ostanek se razbije na komponente. Na vrhu piše, kdaj je material kompleten.",
      "Novo naročilo dobi samo material, ki ga ne potrebujejo krovni nalogi v delovnem planu. Če bi moral vzeti rezerviran material, opozorilo našteje prizadete krovne naloge (najprej tiste, ki so v planu najkasneje) s količino in začetkom v planu.",
      "Če je za izdelek aktiven nalog, Dobavni rok pokaže material z naloga, ki ga v kosovnici ni (kosovnica morda ni popolna). Brez kosovnice javi, da je ni našlo.",
      "Iskalnik identa (šifra ali naziv) je enoten za Dobavni rok, Višek materiala in Primerjavo kosovnic.",
    ],
  },
  {
    verzija: "43.02",
    datum: "29. 11. 2026",
    spremembe: [
      "Izhod odjavi uporabnika in pokaže prijavno okno; zavihka brskalnika ne zapre več.",
      "Super Admin iz FinOS vidi vse strani ne glede na Dostop uporabnikov; v tabeli ima oznako Super Admin in zaklenjene kljukice. Potrebna migracija 045_super_admin.sql.",
    ],
  },
  {
    verzija: "43.01",
    datum: "26. 11. 2026",
    spremembe: [
      "Produktivnost → Zaključeni krovni: klik na krovni odpre desni panel »Odstopanje« - strošek ur nad normativom (delo 25 €/h + delovno mesto 25 €/h + oportunitetni strošek = izgubljen dobiček na uro kapacitete, privzeto 200 €/h). Urne postavke se urejajo v panelu in veljajo za vse krovne. Manj ur od normativa = prihranek (zeleno).",
      "Vzrok odstopanja (seznam) in razlaga se shranita v bazo s posnetkom ur, postavk in zneskov (kdo / kdaj); krovni s shranjeno razlago ima značko »razlaga«. Potrebna migracija 044_odstopanja_krovnih.sql.",
      "Izvoz »E-mail (Outlook)«: prenese .eml, ki ga Outlook odpre kot novo sporočilo (prejemnik prazen) - navadno besedilo brez tabel (»Pozdravljeni,«, prazne vrstice za uvod, ure, strošek in nalogi v alinejah, »Lep pozdrav,«), ki se v Outlooku ureja kot običajen e-mail; vse podrobnosti v PDF priponki. Izvoz »PDF - odstopanje« prenese samo PDF.",
    ],
  },
  {
    verzija: "42.03",
    datum: "26. 11. 2026",
    spremembe: [
      "Produktivnost → Zaključeni krovni: izbira obdobja za nazaj (30 dni, 3 mesece, 1 leto, vse) in iskanje po krovnem, nalogu, nazivu ali šifri izdelka. FIN:TV ostane na zadnjih 30 dneh; PDF izvozi prikazano.",
      "Delovni plan: okno krovnega pokaže tudi zaključene naloge (iz prejšnjih uvozov) z oznako »zaključen« - zaključen krovni ni več videti prazen. Ko so zaključeni vsi nalogi, okno opozori, naj krovnega ne odstranjuješ (šteje se v Zaključene krovne).",
    ],
  },
  {
    verzija: "42.02",
    datum: "26. 11. 2026",
    spremembe: [
      "Višek materiala: nova kontrola 3 - prevzem iz proizvodnje. Če je z naloga prevzetih manj kosov, kot je razpisanih (npr. 9 od 10 peči), izračuna material za neizdelane kose in ga prišteje k razlagi viška; pri aktivnem nalogu opozori, da so kosi morda še v delu. Kontrola zaloge je zdaj 4.",
      "Sync: nov izvoz »Prevzem iz proizvodnje« (Prevzem_proizvodnja.xlsx) - potrebna migracija 043_prevzem_proizvodnje.sql.",
    ],
  },
  {
    verzija: "42.01",
    datum: "26. 11. 2026",
    spremembe: [
      "Proizvodnja → Orodja: nova stran »Višek materiala« (testna verzija) - izbereš krovni ali delovni nalog (tudi zaključen), z »Dodaj artikel« vpišeš idente in kose viška ter klikneš »Preveri«.",
      "Kontrola 1 - kosovnice: koliko kosov identa gre na izdelek vsakega naloga, mesta v kosovnici in primerjava s podobnimi izdelki (podoben naziv; isti ident ali enakovredna komponenta). Ocena je vedno »verjetno pravilna« / »verjetno napačna«.",
      "Kontrola 2 - izdani material: izdano na nalog proti planu DN in trenutni kosovnici (razlika po nalogih, opozorilo, če se je kosovnica spremenila po razpisu). Kontrola 3 - matična zaloga za kontrolo skladiščnika in aktivni nalogi, ki ident še potrebujejo. Na vrhu predlog, kaj narediti z viškom.",
      "Uvoz Izdaj v proizvodnjo shrani tudi zaključene naloge zadnjih 13 mesecev (za Višek materiala; Doizdaja in Pripravljenost ostaneta na aktivnih). Potrebna migracija 042_visek_materiala.sql in ponoven uvoz Izdaj.",
    ],
  },
  {
    verzija: "41.01",
    datum: "24. 11. 2026",
    spremembe: [
      "Normativi: nov zavihek »Operacije proizvodnje« - za vsako šifro z normativom proizvodnje razdelitev na operacije (razrez, krivljenje, varjenje, brušenje ...) z delovnim mestom, vsota operacij in stanje (razdeljen / ni razdeljen / vsota ≠ P). Podatki se uvozijo po pregledu analize normativov.",
      "Baza: šifrant operacij proizvodnje (fp_operacije) z privzetim delovnim mestom in tabela normativov operacij (fp_normativi_operacije) - migracija 040.",
    ],
  },
  {
    verzija: "40.03",
    datum: "23. 11. 2026",
    spremembe: [
      "Prioritete: nov format izvoza PDF (A4 za tisk) v vseh zavihkih - odpreme po tednih, prioritete nalogov (zamuja / po prvi odpremi ali po krovnih), po artiklih in zasedenost naročil; isti filtri in razvrščanje kot Excel.",
    ],
  },
  {
    verzija: "40.02",
    datum: "23. 11. 2026",
    spremembe: [
      "FIN:TV Prioritete krovnih: objavijo se samo krovni, ki jih delovni plan oddelka postavi v tekoči ali naslednji teden (isti razpored kot workflow na TV).",
      "FIN:TV Prioritete krovnih: odpreme po delovnih nalogih - dan odpreme, ident, naziv, delovni nalog, količina, kupec in lokacija (delavec med kosi krovnega najde prave).",
    ],
  },
  {
    verzija: "40.01",
    datum: "23. 11. 2026",
    spremembe: [
      "FIN:TV - nova komponenta »Prioritete krovnih« (vsak oddelek svoja): za vsak krovni nalog iz delovnega plana oddelka vse odpreme, ki čakajo nanj - datum, kosi, družina, kupec in stanje (zamuja, danes, jutri, čez N dni, nalog zamuja), zgoraj koliko kosov je naročenih, v koliko naročilih in koliko gre na zalogo. Enak izračun kot stran Prioritete (potrjena naročila, samo izdelki) - iskanje številke krovnega pokaže iste odpreme.",
      "Objava samodejno po uvozu Naročil, Odprem, Delovnih nalogov ali Materiala, po Shrani plan in z gumbom Sync (Podatki → Sync v TV, nov kvadratek »Prioritete krovnih«); na strani Prioritete gumb FIN:TV z opisom.",
      "Potrebna FinOS migracija 031_fin_tv_prioritete_krovnih.sql (in 030 animirane objave).",
    ],
  },
  {
    verzija: "39.02",
    datum: "23. 11. 2026",
    spremembe: [
      "Delovni plan → Privzeti zaposleni: sprememba privzetega števila oseb (npr. Dodatno delo 1 → 0) ne spremeni več dni, na katerih so na planu krovni ali naloge - ti dnevi obdržijo dosedanje število oseb (zapiše se posebej za dan). Novo privzeto velja samo za dneve brez dela.",
    ],
  },
  {
    verzija: "39.01",
    datum: "20. 11. 2026",
    spremembe: [
      "Pripravljenost materiala: nov vrstni red razdelitve zaloge in dobav - med krovnimi po začetku v delovnem planu, znotraj krovnega po najzgodnejši odpremi naloga (ista razdelitev naročil kot pri Zamudah dobav), nalogi brez odpreme zadnji. Rok izdelave iz ERP se ne upošteva več (prej je pri enakem začetku odločala številka naloga).",
      "Nov gumb »Prioritete za material« pri razprtem krovnem (levo od izvoza): seznam nalogov krovnega z nazivom, izdelkom, kosi, prvo odpremo, začetkom in stanjem materiala; klik na stanje pokaže ves material naloga (tudi pokrit z zalogo).",
      "V oknu lahko spremeniš vrstni red nalogov (puščici ali vpis mesta) - predogled materiala se preračuna sproti, »prej:« pokaže spremembo. Shranjen vrstni red velja samo za material (odpreme in plan ostanejo), je uraden za vse (stran, izvozi, FIN:TV) do »Resetiraj prioritete«. Krovni z ročnim vrstnim redom ima oznako »ročni red«, na PDF / TV je zapisano.",
      "Potrebna migracija 039_material_vrstni_red.sql (do takrat deluje samo predogled).",
    ],
  },
  {
    verzija: "38.06",
    datum: "20. 11. 2026",
    spremembe: [
      "Pripravljenost materiala: jasnejša imena stolpcev količin - Še za izdati (prej Potrebno), Pokrije zaloga (prej Z zaloge), Čaka dobavo (prej Z dobave), Manjka (prej Ni naročeno). Velja Še za izdati = Pokrije zaloga + Čaka dobavo + Manjka.",
      "Pod tabelo materiala krovnega je legenda z razlago vsakega stolpca, razlaga je tudi v namigu glave stolpca. Enaka imena so v izvozu Excel / TXT.",
      "PDF in FIN:TV: stolpec KOLIČINA je razdeljen na ČAKA DOBAVO (naročeno, še ni v hiši) in MANJKA (ni naročeno - treba naročiti), na dnu strani je legenda.",
    ],
  },
  {
    verzija: "38.05",
    datum: "18. 11. 2026",
    spremembe: [
      "Podatki → Sync v TV: gumb Sync tudi za »Delo - prejšnji dan« in »Zaključeni krovni« (prej samo ob uvozu poročanega dela).",
      "FIN:TV »Sync vse« (Sync v TV in v glavi) objavi VSE komponente - plan vseh oddelkov, pripravljenost materiala, delo prejšnjega dne in zaključene krovne (prej samo plan).",
      "FIN:TV: Delo in Delovni plan pošljeta glavne družine in kose krovnega (OCB 4 kos · OCA 2 kos) namesto naročnika - krovni ima lahko naloge več naročnikov.",
    ],
  },
  {
    verzija: "38.04",
    datum: "18. 11. 2026",
    spremembe: [
      "FIN:TV: vse komponente (Delo - prejšnji dan, Zaključeni krovni, Pripravljenost materiala, Delovni plan, Pregled) gredo na TV kot podatki namesto slik PDF - FIN:TV jih prikaže kot animacijo za delavce (Finesek po celicah: zaskrbljen, ko zaostajamo / material manjka / rok je blizu, vesel po planu, ponosen ob nadurah).",
      "Objave so zato veliko hitrejše (ni izdelave PDF in slik). Potrebna migracija FinOS 030; do takrat ostane objava kot prej (strani PDF). Izvozi PDF ostanejo nespremenjeni.",
    ],
  },
  {
    verzija: "38.03",
    datum: "18. 11. 2026",
    spremembe: [
      "Pripravljenost materiala: stolpec Pride kaže rok dobave iz naročila. Če je rok že mimo in material še ni prevzet, piše rdeče »zamuja« z izvirnim rokom (prej je bil prikazan današnji datum). Enako v izvozu, PDF in FIN:TV (stolpec Prihod).",
      "Pripravljenost materiala: naročilo z vpisanim delovnim nalogom (postavka naročila) najprej pokrije ta nalog, ostanek je prost za ostale naloge (prej ga je lahko porabil nalog z zgodnejšim začetkom v planu).",
      "Pripravljenost materiala: nepotrjen rok dobave (želeni ali predviden), ki je že mimo, se šteje kot »ni znano« - tudi Material kompleten krovnega je takrat »ni znano«. Material kompleten pokaže »zamuja«, ko so vsi potrjeni roki mimo in material še ni prevzet.",
    ],
  },
  {
    verzija: "38.02",
    datum: "17. 11. 2026",
    spremembe: [
      "Pripravljenost materiala: stolpec Izdelek je zamenjal stolpec Družina - glavne družine izdelkov vseh nalogov krovnega iz normativov (OCB-e, OCB-k → OCB; več družin, npr. »OCB, ODC«). V razprti vrstici so nalogi krovnega z identom in družino.",
      "Pripravljenost materiala → izvoz: Excel in besedilo (.txt) za skupni pregled ali vse vrstice prikazanih krovnih, PDF (en list 16:9 na krovni). V razprti vrstici izvoz posameznega krovnega (PDF, Excel, besedilo). Po materialu: Excel in besedilo.",
      "FIN:TV - nova komponenta Pripravljenost materiala (vsak oddelek svoja): za vsak krovni iz delovnega plana oddelka list z materialom, ki ni na zalogi (šifra, material, količina, naročilo, prihod, stanje), krovni z vsem materialom v hiši na zbirnem listu. Objavi se sama po uvozu izdaj, materiala, naročil ali nalogov, po Shrani plan in z gumbom Sync na strani Sync v TV; strani veljajo 3 dni. FinOS: migracija 029_fin_tv_pripravljenost_materiala.sql.",
    ],
  },
  {
    verzija: "38.01",
    datum: "17. 11. 2026",
    spremembe: [
      "Nova stran Proizvodnja → Planiranje → Pripravljenost materiala: ali je ves material za krovne naloge na zalogi in kdaj pride manjkajoči. Zaloga matičnega skladišča in odprta naročila dobaviteljem se razdelijo po vrstnem redu delovnega plana (najprej nalogi z najzgodnejšim začetkom, nato ostali po roku). Zaloga ostalih skladišč se ne šteje (vidna samo informativno).",
      "Stanja: Na zalogi, Pride pravočasno, Rok dobave zapadel, Pride prepozno (po začetku v planu), Ni naročeno - kartice so hkrati filter. Zavihek Po nalogih: krovni nalog z začetkom v planu, dnem, ko je material kompleten, in rezervo v dneh; razpre se v manjkajoč material z naročili. Zavihek Po materialu: kateri krovni čakajo na material in odprta naročila. Filter V delovnem planu / Vsi aktivni, izvoz v Excel.",
      "Nov sync izvoz »Naročila dobavitelju« (Narocila_dobavitelju.xlsx): uvozijo se samo odprte postavke (brez okvirnih naročil). Rok dobave: potrjen → želeni → predviden. Baza: migracija 038_dobave_materiala.sql.",
    ],
  },
  {
    verzija: "37.02",
    datum: "16. 11. 2026",
    spremembe: [
      "Doizdaja → Aktivni nalogi: v filtru »Material razprtega naloga« je nov checkbox »Ne šteje« - izklopljen skrije material skupin, ki se ne štejejo v delež izdanega (npr. pločevina).",
    ],
  },
  {
    verzija: "37.01",
    datum: "16. 11. 2026",
    spremembe: [
      "Nova stran Podatki → Sync v TV: stanje vseh komponent FIN:TV (delovni plan po oddelkih, Delo - prejšnji dan, Zaključeni krovni) - ikona stanja, zadnja objava, koliko strani TV kaže danes. Delovni plan se objavi z gumbom Sync (vsak oddelek ali Sync vse) iz shranjenega plana - plana ni treba odpirati in shranjevati. Delo - prejšnji dan in Zaključeni krovni imata značko »Samodejno ob syncu« in čas uvoza Poročanega dela.",
      "Objave na TV tečejo v ozadju ena za drugo (tudi ob menjavi strani). Ikona stanja (zelena kljukica = objavljeno, modra vrteča = objavljam, modra ura = čaka, rumen klicaj = danes ni strani, rdeč križec = napaka) je na kvadratku FIN:TV na strani in na novem gumbu FIN:TV v glavi (levo od Sync, pojasnilo v hover tekstu, klik odpre seznam s Podrobnosti in Sync vse). Ob koncu objave obvestilo.",
      "Ob zapiranju zavihka ali Izhodu med objavo vprašanje »Objava na TV še teče - res zapreš?«.",
      "Uvoz Poročanega dela ne čaka več na objavo na TV - objava gre v ozadje.",
    ],
  },
  {
    verzija: "36.03",
    datum: "16. 11. 2026",
    spremembe: [
      "FIN:TV »Delovni plan« (workflow): na TV sta zdaj 2 tedna - tekoči in naslednji (kot privzet pogled plana), v ponedeljek se premakne za teden.",
      "FIN:TV »Delovni plan - pregled«: oznaka DANES je na TV vedno pravi dan - za vsak delovni dan se ustvarijo svoje strani (prej je ostal dan, ko je bil plan shranjen). Objava zato traja dlje - Production pusti odprt do obvestila.",
    ],
  },
  {
    verzija: "36.02",
    datum: "13. 11. 2026",
    spremembe: [
      "FIN:TV »Delo - prejšnji dan«: krožnica čez plan (rumena / rdeča) je zdaj zunaj zelenega kroga in ne prekriva več številk; štempljane ure v krogu so v barvi stanja (zelena v planu, rumena do +10 %, rdeča čez plan).",
      "Produktivnost: pogleda »Plan in ure« in »Zaključeni krovni« sta zdaj zavihka (kot Delovni plan); Kontrola produktivnosti je čisto desno ob oddelkih.",
      "Produktivnost: PDF »Delo - prejšnji dan« je nov format v Izvozu zavihka Plan in ure (skupaj z Excelom). Gumb »Na TV« je odstranjen - objava je samodejna ob uvozu Poročanega dela.",
      "Nova komponenta FIN:TV (Delovni plan, Produktivnost): kvadratek z utripajočo ikono TV desno od Podatkov iz ERP - klik pokaže, kateri izpisi strani gredo na TV, v kakšni obliki, kdaj se objavijo, koliko časa veljajo, stanje komponente v FinOS in zadnjo objavo.",
    ],
  },
  {
    verzija: "36.01",
    datum: "13. 11. 2026",
    spremembe: [
      "Nova FIN:TV komponenta »Delo - prejšnji dan« (vsak oddelek svoja): za vsako celico krog štempljanih ur proti planu prejšnjega delovnega dne - zelena krožnica do 100 %, nad 100 % dodatna širša krožnica (do 110 % rumena, nad 110 % rdeča), pod krogom ure po krovnih nalogih s porabo % ter izven plana / režija; zgoraj desno oddelek skupaj. Stran 16:9 (na TV čez cel zaslon).",
      "Objavi se sama ob vsakem uvozu Poročanega dela (Sync zjutraj / popoldan) in velja samo ta dan. Ročno: Zasedenost → Produktivnost → Na TV (moder). Potrebna skripta FinOS 027_fin_tv_delo_prejsnji_dan.sql.",
    ],
  },
  {
    verzija: "35.05",
    datum: "13. 11. 2026",
    spremembe: [
      "FIN:TV popravek: objava plana se je ustavila, ko je bil zavihek Production v ozadju (brskalnik zamrzne izris PDF) - zdaj teče naprej tudi v ozadju.",
      "FIN:TV: tekoči teden je na TV takoj (~pol minute po Shrani plan), ostali tedni se objavijo, ko so pripravljeni. Ob začetku obvestilo, koliko tednov se objavlja. Nov Shrani plan prekine prejšnjo objavo istega oddelka (prej sta tekli dve hkrati).",
    ],
  },
  {
    verzija: "35.04",
    datum: "13. 11. 2026",
    spremembe: [
      "Delovni plan → Shrani plan na FIN:TV objavi tudi workflow (kaj je treba narediti), enako kot pregled: vsak oddelek svojo komponento, za vsak teden od tekočega do konca plana svoj PDF, TV kaže tekoči teden in v ponedeljek sam preklopi. Obvestilo pove, koliko tednov in strani je bilo objavljenih za workflow in za pregled. Potrebna skripta FinOS 026_fin_tv_workflow_po_oddelkih.sql.",
    ],
  },
  {
    verzija: "35.03",
    datum: "12. 11. 2026",
    spremembe: [
      "Delovni plan → Shrani plan objavi pregled (roki) na FIN:TV: za vsak teden od tekočega do konca plana svoj PDF (plan za 3 mesece = ~13 tednov). TV kaže tekoči teden in v ponedeljek sam preklopi na naslednjega. Vsak oddelek ima na TV svojo komponento. Objava teče v ozadju po shranjevanju; ko je končana, se pokaže obvestilo. Če je komponenta v FIN:TV izklopljena, se nič ne objavi.",
    ],
  },
  {
    verzija: "35.02",
    datum: "12. 11. 2026",
    spremembe: [
      "PDF - pregled (roki) na novo: vsaka celica na svojem listu A4 pokončno kot navpičen procesni flow. Levo velika puščica časa z rokom (do) in začetkom (od) vsakega koraka, na sredini barvni krogi s številko koraka in puščicami, ob krogu pasica s krovnim nalogom, pod njo nalogi in kosi. Če je besedila veliko, so pasice izmenično levo in desno; sicer vse desno. Oranžna oznaka DANES na puščici časa, rdeč rok, če se konča po odpremi.",
    ],
  },
  {
    verzija: "35.01",
    datum: "12. 11. 2026",
    spremembe: [
      "Delovni plan → Izvoz: nov »PDF - pregled (roki)«. Levo časovnica z dnevi, za vsako celico svoj stolpec, krovni nalogi kot okvirčki od dneva začetka do roka (povezani s puščicami, vzporedni drug ob drugem). V okvirčku krovni nalog, število nalogov in kosov, spodaj velik rok »do Pet 20.11«; rdeče, če se plan konča po odpremi. Danes je označen z oranžnim pasom. Za obešanje na celico in za FIN:TV - poudarek je na datumih, workflow PDF pa ostane za to, kaj je treba narediti.",
    ],
  },
  {
    verzija: "34.02",
    datum: "12. 11. 2026",
    spremembe: [
      "Vijačni material: seznam so vsi aktivni identi s klasifikatom 028, 060 in 064 - nov ident na seznamu identov se pojavi sam (z zalogo 0), naziv in EM se vzameta iz identov. Neaktiven ident ostane viden, dokler ima zalogo. Potrebna skripta 037_vijacni_material_iz_identov.sql.",
    ],
  },
  {
    verzija: "34.01",
    datum: "11. 11. 2026",
    spremembe: [
      "Nova stran Zasedenost → Produktivnost: delovni plan po celicah in dnevih proti poročanemu delu (štempljanje na naloge). Za vsak dan oranžen stolpec plana (po krovnih) in ob njem stolpec poročanih ur: v planu (zeleno), pred planom (modro), po planu (rumeno), izven plana (sivo), režija; del nad planom je rdeč. Pod stolpcem produktivnost (plan / poročano). Klik odpre podrobnosti (osebe, nalogi, operacije, čas). Pogled teden ali mesec.",
      "Kontrola produktivnosti: krovni nalogi plana po začetku - plan, izdelano, zaslužene ure, poročane ure (tudi pred / po planu), osebe in produktivnost; izvoz v Excel.",
      "Desni panel Kontrola produktivnosti (gumb za prikaz / skritje, kot Kontrola plana): za vsak krovni datum od - do in dve premici - planirane ure ter štempljane ure (zeleno do plana, rdeče čez plan). Razvrstitev po začetku ali po urah čez plan.",
      "Nov izvoz iz ERP Porocano_delo.xlsx (stran Podatki). Uporabijo se poročane ure (ERP razdeli čas med naloge, na katere je delavec hkrati štempljan). Potrebna skripta 036_porocano_delo.sql.",
    ],
  },
  {
    verzija: "33.01",
    datum: "11. 11. 2026",
    spremembe: [
      "Prenovljeni PDF-ji (Gemba walk, Audit, Matrika usposobljenosti, Navodilo za pakiranje): sodobna pisava Inter, manjša glava, razdelki z glavo v prelivu in ikono, vsebina v osenčenem okvirju, manjše besedilo (naslovi razdelkov 10,5 pt, poudarki 9 pt, besedilo 8,25 pt). Ležeče besedilo v zapisniku je pravo ležeče.",
    ],
  },
  {
    verzija: "32.02",
    datum: "11. 11. 2026",
    spremembe: [
      "Gemba walk: v tednu (in v PDF / e-mailu) so samo akcije tega tedna - odprte akcije prejšnjih tednov so samo na tabli izboljšav na koledarju gemb.",
    ],
  },
  {
    verzija: "32.01",
    datum: "11. 11. 2026",
    spremembe: [
      "Zapisnik gembe in audita: urejevalnik besedila z orodno vrstico - krepko, ležeče, podčrtano, prečrtano, naslov, alineje, številčenje, zamik, razveljavi. Oblikovanje se prenese tudi v PDF. Stari zapisniki se prikažejo z alinejami in naslovi.",
    ],
  },
  {
    verzija: "31.09",
    datum: "10. 11. 2026",
    spremembe: [
      "Zamude dobav: zamuda v stolpcu Narejeno je v koledarskih dneh z vikendom v oklepaju, npr. +5 d (+2) - rdeča številka = dnevi vikenda (hover tekst). V Excelu stolpca Dni zamude in Od tega vikend.",
    ],
  },
  {
    verzija: "31.08",
    datum: "10. 11. 2026",
    spremembe: [
      "Zamude dobav: zamuda v stolpcu Narejeno je v delovnih dneh (+3 dd = pet, pon, tor), prej so se šteli tudi vikendi.",
      "Odpreme z istim rokom dobijo peči v vrstnem redu naročil kot na Prioritetah (prej je odločal vrstni red nalogov v krovnem).",
    ],
  },
  {
    verzija: "31.07",
    datum: "10. 11. 2026",
    spremembe: [
      "Zamude dobav: nova tabela Ure za pokritje zamud - po tednih in celicah, koliko peči in ur je treba dodatno narediti, da odpreme ne zamudijo (≈ oseb·dni, odpreme, krovni). Ure so v tednu pred odpremo, odprema v četrtek ali petek: isti teden, zapadle: tekoči teden.",
    ],
  },
  {
    verzija: "31.06",
    datum: "10. 11. 2026",
    spremembe: [
      "Zamude dobav: zamujene peči zaradi poznega plana se ne odpišejo več - proizvodnja dela naprej in jih konča takoj, ko lahko, pri tem vzamejo peči naslednjim odpremam (npr. Baltic 1. 12. narejeno 4. 12., odprema 9. 12. pravočasno). Presežek nad 100 % se še vedno ujame z nadurami.",
      "Nov stolpec Narejeno: dan zadnje peči po planu in dni zamude (+4 d); pri presežku piše nadure.",
      "Nova kartica Zapadlo: rok odpreme je že mimo, peči niso narejene (prej pod Plan po roku).",
    ],
  },
  {
    verzija: "31.05",
    datum: "10. 11. 2026",
    spremembe: [
      "Zamude dobav: nov preklopnik Plan (Vse / Na planu / Ni na planu) - odpreme brez kosov na planu se lahko skrijejo.",
    ],
  },
  {
    verzija: "31.04",
    datum: "10. 11. 2026",
    spremembe: [
      "Delovni plan: dnevi nad 100 % so črtasti samo v ozadju traku (rdeče črte čez oranžno) - krovni, ure in nalogi na traku ostanejo vidni.",
    ],
  },
  {
    verzija: "31.03",
    datum: "10. 11. 2026",
    spremembe: [
      "Delovni plan: zelena črtica na traku kaže izdelano od razpisanih kosov nalogov postavitve (krovni s 100 pečmi: vsaka izdelana peč = 1 %).",
      "Okno postavitve: tabela nalogov je ožja - izdelano/razpisano v enem stolpcu (izdelano zeleno), brez stolpca Ostane, krajši rok; vodoravni drsnik ne prekrije več zadnje vrstice, gumb X je manjši.",
    ],
  },
  {
    verzija: "31.02",
    datum: "10. 11. 2026",
    spremembe: [
      "Popravek: že shranjen delovni plan se ob odprtju ne pretvarja več znova (prekrivanje, ki ga narediš, ostane).",
      "Okno postavitve: pri nalogih so Razpisano, Izdelano, Ostane in Drugje (kosi v drugih postavitvah krovnega) - jasno, zakaj gre v plan največ npr. 6 kosov.",
      "Črtica napredka na traku je zelena (temna = zaostaja), v namigu je napredek po nalogih; zaključen nalog (ni več v uvozu) šteje kot izdelan.",
    ],
  },
  {
    verzija: "31.01",
    datum: "10. 11. 2026",
    spremembe: [
      "Delovni plan ne premika več postavitev samodejno: vsaka postavitev računa s celo kapaciteto svoje celice, postavitve se med seboj ne čakajo. Prekrivanje pokaže presežek (200 %, 300 % ...) - dnevi nad 100 % so oranžno-rdeče črtasti, odstotek rdeč.",
      "Postavitev je zaklenjena na naloge in kose ob planiranju: nov nalog, ki ga vodja doda v krovni, se ne doda sam (na zadnji postavitvi krovnega je rumena značka +h z nalogi, ki niso na planu).",
      "Izdelani kosi ne skrajšajo več traku: na dnu traku je črtica, koliko je izdelano od planiranega (temna = zaostaja za planom do danes).",
      "Obstoječe postavitve so ob prvem odprtju pretvorjene tako, da plan ostane enak (dejanski začetek, zaklenjena vsebina) - plan je treba enkrat shraniti.",
      "Nov zavihek Zamude dobav: koliko peči po odpremah plan ne pokrije zaradi dni nad 100 % (pa tudi plan po roku in kosi, ki niso na planu), do izbranega datuma, z izvozom v Excel. Spodaj seznam celic nad 100 % s presežkom ur.",
      "Kontrola plana: VD200 z datumom in uro izvoza ter uvoza. Če je kdo medtem uvozil novejše podatke, se pokaže opozorilo z gumbom Osveži podatke.",
    ],
  },
  {
    verzija: "30.08",
    datum: "10. 11. 2026",
    spremembe: [
      "Vijačni material na telefonu: brez opisa pod naslovom, filtri Šifra, Naziv in Lokacija v eni vrstici (lokacija kot spustni seznam), kartica s filtri se prilepi pod glavo.",
      "Ob tapu v iskalno polje se seznam pomakne tik pod filter, spodnja vrstica z gumbi se med tipkanjem skrije - zadetki so vidni nad tipkovnico. Pod filtrom piše, koliko materialov ustreza.",
      "Kartice materiala na telefonu so nižje, dolgi nazivi se prelomijo in ne razširijo strani.",
      "Vsa iskalna polja imajo gumb × za brisanje, tipka Išči na telefonu zapre tipkovnico.",
      "Stran ne more biti širša od zaslona tudi v starejših brskalnikih na telefonu (npr. Samsung Internet).",
    ],
  },
  {
    verzija: "30.07",
    datum: "10. 11. 2026",
    spremembe: [
      "Pregled zasedenosti in Prioritete > Zasedenost naročil: nad pregledom po tednih je izbira prikazanih oddelkov (gumbi z očesom) - posamezne vrstice (npr. Elektro, Testiranje) skriješ in gledaš samo Montažo.",
      "Vrstica Skupaj sešteje samo prikazane oddelke; z enim prikazanim oddelkom je skrita. Izbiro si brskalnik zapomni za vsako stran posebej.",
    ],
  },
  {
    verzija: "30.06",
    datum: "9. 11. 2026",
    spremembe: ["Usposobljenost: številka stopnje v oranžnem krogcu je večja."],
  },
  {
    verzija: "30.05",
    datum: "9. 11. 2026",
    spremembe: [
      "Prioritete: kljukica Pregledano v glavi tabele ne prekriva več gumba za razvrščanje.",
      "Normativi: vnos Velikost je poravnan desno, kot njen naslov.",
    ],
  },
  {
    verzija: "30.04",
    datum: "9. 11. 2026",
    spremembe: [
      "Vse tabele imajo novo obliko: črti levo in desno, bolj zaobljeni koti, modernejša glava z oranžno črto in ločili med stolpci, napisi niso več z velikimi črkami.",
      "Ikona za razvrščanje je v kotu celice glave, napisi številskih stolpcev so poravnani s številkami.",
    ],
  },
  {
    verzija: "30.03",
    datum: "9. 11. 2026",
    spremembe: [
      "Usposobljenost: obrazi Fineska imajo spet kovinski okvir pečice. Značka mentorja pri stopnji 5 je večja, zelena z zlatim bleščečim robom.",
    ],
  },
  {
    verzija: "30.02",
    datum: "9. 11. 2026",
    spremembe: [
      "Usposobljenost: stopnje prikazuje glava Fineska z obrazom (1 resen, 2 nevtralen, 3 nasmeh, 4 odprt nasmeh, 5 še značka mentorja), brez ocene je prazen kvadratek.",
      "Matrika ima novo obliko tabele (robovi, zaobljena glava, ločila med stolpci, enake širine stolpcev). Na izpitni poli je gumb Izbriši oceno.",
      "Termin ocenjevanja je zdaj za osebo: oddelek, osebe, tema in obdobje na koledarju tednov. Termin je viden v celici matrike. Za bazo je ročna skripta 035.",
      "Izobraževanja uporabljajo isti koledar tednov kot Produktivnost (skupna komponenta).",
      "Preklopnik sam v vrstici (npr. v oknu) je širok samo toliko, kot potrebuje; čez celo širino gre šele nad 60 % prostora.",
    ],
  },
  {
    verzija: "30.01",
    datum: "9. 11. 2026",
    spremembe: [
      "Nova stran Usposobljenost (Proizvodnja → Management): matrika znanja zaposlenih v dveh zavihkih - Proizvodnja po delovnih mestih in Montaža po družinah izdelkov (brez končnic -e, -k, -o).",
      "Stopnje 1-5 prikazuje Finesek: na 1 je samo obris, na 2 dobi telo, na 3 in 4 nogi, na 5 še roki in lahko uči druge. Klik na celico odpre izpitno polo.",
      "Predogled in tisk PDF (A4 ležeče, za delovna mesta) ter Excel z dodatnim stolpcem za zapiske. V glavi stolpca je tedenski termin naslednjega ocenjevanja.",
      "Nova stran Izobraževanja: koledar terminov ocenjevanja po tednih in zgodovina izpitov (čas, ocenjevalec, rezultat, ocena, razlogi, komentar). Za bazo je ročna skripta 034.",
      "Skladišče: nov razdelek Material, Doizdaja materiala je premaknjena vanj.",
    ],
  },
  {
    verzija: "29.01",
    datum: "3. 11. 2026",
    spremembe: [
      'Nov razdelek Podatki → Nastavitve → Dostop uporabnikov: tabela uporabnikov s kljukico za vsako stran (in "Vse" za vse strani, tudi nove). Meni in domača stran pokažeta samo dovoljene strani, ostale so zaklenjene.',
      "Uporabnik z eno samo stranjo (npr. vijacni@fines.si → Vijačni material) gre po prijavi naravnost na to stran. Nov uporabnik nima dostopa, dokler mu ga ne dodeliš. Za bazo je ročna skripta 033.",
      "Vijačni material ima novo ikono (matica namesto lešnika).",
    ],
  },
  {
    verzija: "28.01",
    datum: "3. 11. 2026",
    spremembe: [
      "Nova stran Vijačni material (Proizvodnja → Podatki proizvodnje) nadomesti Power App in Microsoft List: iskanje po šifri in nazivu, filter lokacije, izbira materiala s tapom.",
      "Prilagojena za telefon: kartice materiala, spodnja vrstica z gumboma Zaloga in Lokacija, velika vnosna polja. Ob izbiri drugega materiala vpraša, ali res želiš izbrati več materialov.",
      "Sprememba zaloge v treh načinih: Prejem (prišteje), Odpis (odšteje) in Popis (preštet točno stanje). Sproti pokaže izračun (npr. 2.650 + 425 = 3.075), odpisa več od zaloge ne dovoli, opozori na verjetne napake vnosa.",
      "Vsaka sprememba zaloge ali lokacije se zapiše v zgodovino (kdo, kdaj, iz česa v kaj) - zavihek Zgodovina. Za bazo sta ročni skripti 031 (tabele) in 032 (enkraten uvoz iz CSV, šifre iz identov).",
    ],
  },
  {
    verzija: "27.04",
    datum: "3. 11. 2026",
    spremembe: [
      "Primerjava kosovnic: nov preklop Namen primerjave (Pregled kosovnice / Predelava) nad oknoma; prikaže se samo rezultat izbranega namena.",
      "Iskanje komponente in gumb Primerjaj sta med oknoma IDENT 1 in IDENT 2. Gumb Osveži je odstranjen (stran se po syncu osveži sama).",
      "Izbrana identa, filtri oken in namen ostanejo po osvežitvi strani in menjavi strani.",
      'Nova ikona "i" s pojasnilom, kaj se spremeni v rezultatu, samo pri nastavitvah z nedirektnim učinkom: Upoštevaj zalogo (prej Upoštevaj zalogo sestavov), Ne uporabi ponovno, Polizdelke 096/097 naroči cele, Nepotrjena naročila (Prioritete), Samo kar je na zalogi (Pakiranje).',
    ],
  },
  {
    verzija: "27.03",
    datum: "3. 11. 2026",
    spremembe: [
      "Nov načrt predelave 1 → 2 in 2 → 1 z izbiro količine: skupne uporabne sestave in komponente najprej odšteje od obstoječih izdelkov, ne glede na različne nadrejene sestave.",
      "Predelava ohrani različne sestave v hierarhiji. Polizdelki 096/097 se privzeto naročajo kot celota. Dodane so izključitve ponovne uporabe in ločena Excel izvoza s hierarhijo, prevzemom ter sledjo ponovno uporabljenih delov.",
      "Uvoz identov na novo, enako kot material: shranjuje po kosih, zato ne preseže več časovne omejitve baze. Nobena šifra se ne skrije. Za bazo je ročna skripta 030 (nadomesti 028/029).",
    ],
  },
  {
    verzija: "27.02",
    datum: "3. 11. 2026",
    spremembe: [
      "Popravek uvoza identov: klasifikat izračuna baza. Pripravljena je ročna skripta 028 za popravek že ustvarjene funkcije.",
      "Primerjava kosovnic: oznaki IDENT 1 in IDENT 2, gumb Primerjaj nad oknoma, zgoščen enovrstični prikaz in majhna gumba +/− v glavi hierarhije.",
      "Iskanje komponent v obeh kosovnicah razkrije nadrejene sestave, fluorescentno rumeno označi zadetke in omogoči premik med pojavitvami. Popravljeni šumniki v glavi primerjave.",
    ],
  },
  {
    verzija: "27.01",
    datum: "3. 11. 2026",
    spremembe: [
      "Novo orodje Primerjava kosovnic: iskanje identov, klasifikati in statusi, dve hierarhični kosovnici z razpiranjem nivojev ter primerjava razlik po sestavih.",
      "Material za skladišče upošteva zalogo podsestavov in razvije le nepokrito količino brez dvojnega štetja. Primerjava ima izvoz v Excel.",
      "Sync iz ERP vključuje Identi.xlsx in Kosovnice.xlsx; za pripravo baze je priložena ročna skripta 027. Obstoječi ID-ji identov se ohranijo.",
    ],
  },
  {
    verzija: "26.10",
    datum: "2. 11. 2026",
    spremembe: [
      "Meni proizvodnje: Rutina vodij in Produktivnost sta neposredno v razdelku Rutinsko delo; vmesni spustni meni Rutina je odstranjen.",
    ],
  },
  {
    verzija: "26.09",
    datum: "30. 10. 2026",
    spremembe: [
      "Doizdaja: v filtru »Ne štej v delež izdanega« je pred nazivom skupine še klasifikat (npr. »096 · Pločevina«), skupine so razvrščene po klasifikatu. Iskanje v filtru najde skupino tudi po številki.",
      "Doizdaja: privzeto se v delež izdanega ne štejejo še skupine s klasifikati 051, 052, 060, 061, 062 in 064 (poleg pločevine in polizdelkov).",
    ],
  },
  {
    verzija: "26.08",
    datum: "29. 10. 2026",
    spremembe: [
      "Doizdaja - celozaslonski prikaz: nov modri gumb Osveži v glavi - podatki se znova naložijo v ozadju, prikaz ostane čez cel zaslon.",
      "Sync na enem zavihku ali oknu (npr. aplikacija na prvem monitorju) takoj osveži tudi ostala odprta okna istega brskalnika (npr. zaslon v skladišču na drugem monitorju) - brez klika in brez izhoda iz celozaslonskega prikaza. Samodejna osvežitev vsaki 2 minuti ostane.",
    ],
  },
  {
    verzija: "26.07",
    datum: "29. 10. 2026",
    spremembe: [
      "Delovni plan: desno zgoraj je zdaj pregled virov podatkov kot na ostalih straneh (krogec stanja in čas uvoza nalogov; z odprto Kontrolo plana še naročila, odpreme in material). Klik odpre stran Podatki.",
      "Po syncu se Delovni plan sam osveži; če imaš neshranjene spremembe plana, se ne osveži (spremembe ostanejo), pokaže pa obvestilo, da so na voljo novi podatki.",
    ],
  },
  {
    verzija: "26.06",
    datum: "29. 10. 2026",
    spremembe: [
      "Meni: razprti razdelki in moduli ostanejo razprti, ko odpreš stran v drugem razdelku - zapreš jih samo s klikom. Razdelki so privzeto zloženi, razdelek strani, na katero greš, se razpre sam.",
    ],
  },
  {
    verzija: "26.05",
    datum: "29. 10. 2026",
    spremembe: [
      "Doizdaja - obvestilo v Teams: na vsakem materialu je kljukica za obvestilo, gumba Izberi vse / Odznači vse in modri gumb Obvesti v Teams. Okno pokaže predogled (material, nalogi s krovnim, količina, rok) in pošlje sporočilo v chat Skladišče obveščanje.",
      "Sporočilo sestavi aplikacija (Teams kartica): za vsak material okvir v barvi dni čakanja (zelena / rumena / rdeča), količina za izdajo, prevzeto, zaloga, nalogi z rokom in gumb Odpri Doizdajo. Več kot 8 materialov gre v več kartic.",
      "Po pošiljanju se pri materialu pokaže »Obveščeno 29. 10. 10:15« (s pošiljateljem v hover tekstu) in število novih nalogov, ki še niso bili v obvestilu - isti material se ne pošilja po nepotrebnem dvakrat.",
      "Pošiljanje gre prek strežnika aplikacije (naslov webhooka je skrit, samo za prijavljene). Baza: migracija 026_doizdaja_obvestilo.sql.",
    ],
  },
  {
    verzija: "26.04",
    datum: "29. 10. 2026",
    spremembe: [
      "Sync: zaklep v bazi - isto datoteko lahko naenkrat uvaža samo en uporabnik. Če dva kliknete Sync hkrati, drugi dobi obvestilo »ravnokar uvaža …« in datoteka se ne uvozi dvakrat. Zaklep po 5 minutah poteče (npr. zaprt brskalnik med uvozom).",
      "Stanje »sinhronizirano« zdaj primerja čas datoteke v mapi s časom datoteke, ki je bila nazadnje uvožena (prej s časom uvoza) - ura na serverju z izvozi ne vpliva več na stanje.",
      "Stran Podatki in okno Sync v glavi: nova podatka »Preverjeno« (kdaj so bile nazadnje prebrane datoteke v mapi) in »Uvožena datoteka« (čas uvožene datoteke). »Uvoženo« ostane čas zadnjega uvoza - če v mapi ni novejše datoteke, se ne spremeni.",
      "Firefox si zadnjo izbiro mape zapomni 30 minut - po osvežitvi strani stanje ostane znano (ne sivo).",
      "Baza: migracija 025_sync_stanje.sql.",
    ],
  },
  {
    verzija: "26.03",
    datum: "29. 10. 2026",
    spremembe: [
      "Meni: modul Podatki je pritrjen na spodnji rob levega menija, ločen s črto - viden je vedno, tudi ko meni drsi.",
    ],
  },
  {
    verzija: "26.02",
    datum: "29. 10. 2026",
    spremembe: [
      "Sync deluje tudi v Firefoxu: Sync vse (v glavi ali na strani Podatki) odpre izbiro mape - izbereš mapo z izvozi in uvozijo se samo novejše datoteke. Firefox si mape ne zapomni, zato samodejni sync in stanje datotek brez klika ostaneta samo v Edge in Chrome.",
      "Stran Podatki: novo polje Uvoz več datotek naenkrat - povlečeš poljubne izvoze (npr. vse iz mape), aplikacija jih razporedi po imenu, uvozi samo novejše od zadnjega uvoza, datoteke, ki jih ne pozna, pa prezre (izpiše jih v obvestilu). Ko bo nov izvoz dodan na seznam, se bo začel uvažati sam.",
    ],
  },
  {
    verzija: "26.01",
    datum: "29. 10. 2026",
    spremembe: [
      "Nov sync podatkov iz ERP: aplikacija bere izvoze neposredno iz mape na serverju (\\\\rokadasrv\\RISPSQL$\\Dokumentacija\\Izvoz_excel_dir), ki jo worker posodablja vsakih nekaj ur. Mapo enkrat povežeš z gumbom Poveži mapo (Edge ali Chrome), brskalnik si jo zapomni - nič ni treba nameščati.",
      "Nov gumb Sync v glavi (levo od »i«): krogec pove stanje (zelen = vse sinhronizirano, rdeč = nova datoteka ni uvožena, moder = sync v teku, siv = mapa ni povezana). Klik pokaže datoteke s časom v mapi in časom uvoza ter gumb Sync vse.",
      "Nov modul Podatki (na dnu menija) s stranjo Sync iz ERP: kvadratek za vsako datoteko (nalogi, material, naročila VD200, odpreme VD300, prevzemi, izdaje) s stanjem, časi, rezultatom uvoza in opozorili, gumb Sync za posamezno datoteko, Sync vse in ročni uvoz (povleci datoteko v kvadratek).",
      "Samodejni sync vsakih 5 minut, vklopljiv za posamezen brskalnik (npr. zaslon v skladišču).",
      "Polja za uvoz so odstranjena s strani Zasedenost, Prioritete, Pakiranje in Doizdaja - desno zgoraj je zdaj vir podatkov (stanje in čas uvoza, klik odpre stran Podatki). Po syncu se strani same osvežijo.",
      "Odstranjen star testni sync prek strežnika (stran /test), ki na spletu ni deloval.",
    ],
  },
  {
    verzija: "25.03",
    datum: "29. 10. 2026",
    spremembe: [
      "Doizdaja: barva kartice pove, koliko delovnih dni material čaka na izdajo od prevzema (dan prevzema = 1. dan): 1.-2. dan zelena, 3. dan rumena, od 4. dne rdeča z oznako dni (npr. »6. dan«).",
      "Kartica ne izgine več po izbranem obdobju: ostane, dokler izvoz izdaj ne pokaže, da je material izdan na nalog. Izbirnik »Prevzemi N dni« je odstranjen.",
      "En stolpec na šifro materiala - vsi prevzemi iste šifre so združeni. Šifra je v glavi stolpca večja (različne šifre s podobnim nazivom, npr. cevovodi čiščenja, se ločijo na prvi pogled).",
      "Nove kartice se zaznajo iz prevzemov zadnjih 4 delovnih dni in se shranijo v bazo (čakajoče izdaje); tako ostanejo tudi po tem obdobju. Če je izvoz izdaj starejši od prevzemov, se nove kartice ne zaznavajo.",
      "Kartice-filtri: Nov prevzem, 3. dan, Zamuja, Ni manjkalo. Privzet vrstni red: najprej material, ki najdlje čaka. Zaloga, ki ne pokrije vsega, je na nalogu označena (na voljo X / ni zaloge).",
      "Po nalogih: nova stolpca Prevzeto (datum) in Čaka (delovni dnevi).",
      "Baza: migracija 024_doizdaja_cakanje.sql.",
    ],
  },
  {
    verzija: "25.02",
    datum: "29. 10. 2026",
    spremembe: [
      "Doizdaja - Aktivni nalogi: klik na nalog (puščica ▸) pokaže njegov material - ident, naziv, skupina, planirano, izdano, za izdajo, zaloga, naročeno in stanje (neizdano / delno izdano / izdano). Tabela se razvršča s klikom na glavo.",
      "Nov filter Material razprtega naloga: privzeto sta prikazana neizdan in delno izdan material, izdan se vklopi po potrebi. Gumb Razpri vse / Zloži vse.",
      "Zaloga neizdanega materiala je zelena, če pokrije izdajo (lahko izdaš), sicer rdeča. Skupine, ki se ne štejejo v delež (npr. pločevina), so označene z »ne šteje«.",
      "Iskanje v zavihku Aktivni nalogi najde tudi naloge, ki iskani ident še potrebujejo.",
    ],
  },
  {
    verzija: "25.01",
    datum: "29. 10. 2026",
    spremembe: [
      "Skladišče - nova stran Doizdaja materiala (Rutinsko delo): pokaže material, ki je bil na aktivne delovne naloge izdan samo delno in je zdaj prispel s prevzemom od dobavitelja, ter na katere naloge in koliko ga je treba še izdati.",
      "Uvoz dveh izvozov iz ERP: Kreiranje izdaj v proizvodnjo (shranijo se samo aktivni nalogi, status O in D) in Prevzem od dobavitelja. Krovni nalogi so iz uvoza delovnih nalogov (Zasedenost).",
      "Upoštevajo se samo nalogi, ki so že nabrani: izdanih vsaj 50 % vrstic (nastavljivo), pločevina in polizdelki (P-...) se v delež ne štejejo, ker se izdajo posebej. Nalog brez izdaje ali še v nabiranju se ne pokaže.",
      "Material, ki ga je bilo že pred prevzemom dovolj na zalogi (trenutna zaloga - prevzeto), ni manjkal in je privzeto skrit (kartica Ni manjkalo).",
      "Pogled Po materialu: stolpec za vsak prevzet material (ident, naziv, prevzeto, zaloga, dobavitelj) in pod njim nalogi, grupirani po krovnem, s količino za izdajo - zelena Izdaj, rumena Delno na zalogi, rdeča Ni zaloge.",
      "Pogleda Po nalogih (razvrstljiva tabela, grupiranje po krovnih) in Aktivni nalogi (delež izdanega in stanje vsakega naloga - za kontrolo filtra).",
      "Gumb Zaslon: celozaslonski prikaz za zaslon v skladišču (tudi s povezavo ?zaslon=1), podatki se osvežijo vsaki 2 minuti. Brskalnik si zapomni nastavitve.",
      "Meni: modul trenutne strani se zdaj lahko zloži, razdelki (oranžni naslovi) se razpirajo in zlagajo s klikom. Privzeto je razprt samo razdelek trenutne strani, brskalnik si zapomni izbiro.",
      "Baza: migracija 023_doizdaja.sql.",
    ],
  },
  {
    verzija: "24.06",
    datum: "28. 10. 2026",
    spremembe: [
      "Uvoz delovnih nalogov podpira novo obliko izvoza iz ERP (naslov »DELOVNI NALOGI«, glava v 3. vrstici, datumi kot pravi Excel datumi). Datumi se berejo brez časovnega zamika; stara oblika se še vedno pravilno prebere.",
    ],
  },
  {
    verzija: "24.05",
    datum: "26. 10. 2026",
    spremembe: [
      "Pakiranje: nov stolpec Printano na koncu tabele odprem. Ko prenesete PDF navodil, se pri vsaki natisnjeni odpremi shrani barva lista in pokaže kvadratek te barve; dokler odprema ni natisnjena, je prazno. Hover pokaže čas tiska, prvi tisk in kdo je natisnil; stolpec se razvršča po času tiska.",
      "Ob ponovnem tisku se barva posodobi na zadnjo natisnjeno. Status odpreme se ne spreminja.",
      "Baza: migracija 022_pakiranje_printano.sql.",
    ],
  },
  {
    verzija: "24.04",
    datum: "26. 10. 2026",
    spremembe: [
      "Pakiranje PDF: tabela se nikoli ne prelomi na dva lista. Če checklista ne gre na 1 list, se pisava tabele manjša po 0,5 px (od 12 px do najmanj 11 px). Če tudi tako ne gre ali je palet več kot 4, ostane osnovna velikost in tabela, ki ne gre več na list, gre cela na naslednji list.",
    ],
  },
  {
    verzija: "24.03",
    datum: "26. 10. 2026",
    spremembe: [
      "Pakiranje - izbira barve: pri vsaki odpremi v oknu PDF je majhen kvadratek z barvo; klik odpre izbiro samo izbranih barv (brez besedila).",
      "Privzeto 1 list z lokacijo na odpremo.",
      "Nova logika »1 na paleto (peč)«: vsaka peč je na svoji paleti, checklista ima za vsako paleto svojo manjšo tabelo (Paleta 1 / 2 in peč). Postavke kompleta s pečjo gredo na palete tega kompleta, ostale (vozički, pladnji ...) se enakomerno razdelijo med vse palete (npr. 30 pladnjev na 2 paleti = 15 + 15).",
      "PDF poenostavljen za proizvodnjo: podatki odpreme (kupec, odpremni nalog ...) so manjši, število peči in postavk je majhno desno nad tabelo, glavna je tabela artiklov s kvadratki.",
    ],
  },
  {
    verzija: "24.02",
    datum: "26. 10. 2026",
    spremembe: [
      "Pakiranje: popravljene glave tabel (odpreme in postavke odpreme) - niso več pod prvo vrstico.",
      "Lokacija na PDF je vedno iz stolpca Lokacija v VD300 (ne več kupec); če lokacije ni, piše »Lokacija ni vpisana«. V tabeli sta kupec in lokacija vsak v svojem stolpcu.",
      "Barve: privzeto na izbiro Bela in Fluo rumena (selektor barv ostane). Barvo lista izbereš za vsako odpremo posebej v oknu PDF (spustni seznam z barvo), ni več samodejnega menjavanja; stolpec barve v tabeli je odstranjen.",
      "Privzeto 1 list z lokacijo na paleto (peč).",
      "Checklista: vrstice navpično poravnane (kvadratek in besedilo na sredini vrstice), odstranjeni stolpec Na peč, navodilo o paleti na peč in polja za podpis; pod tabelo je polje Opomba (2-3 vrstice) za ročni zapis po tisku.",
    ],
  },
  {
    verzija: "24.01",
    datum: "26. 10. 2026",
    spremembe: [
      "Proizvodnja: nov razdelek Orodja s prvim orodjem Pakiranje - pregled odprtih odprem VD300 (brez zaključenih in storniranih) za vodjo pakiranja.",
      "Tabela odprem: odprema, datum, kupec, lokacija, status, število peči (= palet), postavke in stanje zaloge (zaloga iz izpisa materiala, razdeljena po datumu odpreme). Klik na vrstico jo označi, puščica pokaže postavke po skupinah (kompleti) z vrsto artikla in zalogo.",
      "Filtri: iskanje (odprema, kupec, lokacija, artikel), kupec, datum odpreme, s pečmi / brez peči, zaloga manjka / na zalogi in kartice statusov odpreme.",
      "PDF navodila za pakiranje za označene odpreme: za vsako odpremo checklista s kvadratki za kljukanje (postavke po skupinah, količina na peč, opozorilo, če artikla ni na zalogi, storitve posebej, podpis pakiral / kontroliral) in A4 list z veliko lokacijo na fluorescentnem ozadju za paleto. Barvo izbereš (več barv se menja po odpremah), list je lahko 1 na odpremo ali 1 na peč (Paleta 1/2).",
      "Povzetek za skladišče (TXT): izbereš, kaj naj skladišče nabere (peči, nape, podstavki, vozički, pladnji, mehčalci ...), samo kar je na zalogi (kar manjka, je posebej), seštevek ali po odpremah; Kopiraj za Teams ali Prenesi .txt.",
      "Uvoz odprem VD300 shrani še lokacijo dostave, skupine postavk (stolpec Oddelek), državo, kupčevo naročilo in opombe; shranijo se tudi odprte odpreme brez naročila VD200. Baza: migracija 021_odpreme_pakiranje.sql (nato odpreme uvozi znova).",
    ],
  },
  {
    verzija: "23.03",
    datum: "23. 10. 2026",
    spremembe: [
      "Kontrola plana: klik na »manjka« ali »DN brez naloga« odpre stanje artikla - zaloga matično, ostala zaloga, naročeno skupaj, planirano DN in prosta zaloga iz izpisa materiala (opozorilo, če se naročeno v ERP razlikuje od VD200).",
      "Popravek: okna (popup) se vedno prikažejo pred stranjo s temnim ozadjem - okno, odprto iz panela kontrole, je bilo prej prosojno in pod planom.",
      "Pod tem tabela vseh naročil artikla (odprema, naročilo in kupčevo naročilo, kupec z lokacijo in državo, status, kosi, pokritje: zaloga / nalog / DN / v odpremi / manjka) in delovni nalogi artikla iz uvoza (razpisano, izdelano, odprto, rok). Opozorilo, če ima ERP več kosov na DN, kot je odprtih nalogov v uvozu.",
    ],
  },
  {
    verzija: "23.02",
    datum: "23. 10. 2026",
    spremembe: [
      "Kontrola plana: ločeno »manjka« (rdeče, ni zaloge ne naloga) in »DN brez naloga« (oranžno, kose pokrije planirana količina DN v ERP, naloga pa ni v uvozu nalogov - npr. zaključen). Postavka samo z DN brez naloga ni več med odprtimi (enako kot na Prioritetah).",
    ],
  },
  {
    verzija: "23.01",
    datum: "23. 10. 2026",
    spremembe: [
      "Delovni plan: nov gumb Kontrola plana (desno ob oddelkih). Odpre desni panel z naročili po prioritetah, seznam krovnih nalogov se skrije. Brskalnik si zapomni, ali je panel odprt.",
      "Lista je ista kot na Prioritetah (ista FIFO razdelitev, potrjena naročila, samo izdelki, zamik dni iz nastavitev Prioritet), prikazane so samo postavke, ki morajo skozi proizvodnjo: kljukica, odprema, ident in naziv, kosi, krovni.",
      "Kljukica se postavi sama, ko so nalogi postavke na planu oddelka z dovolj kosi (zelena, vrstica prečrtana in siva); oranžna = samo del kosov (npr. 40/60), rdeč X = postavka nima delovnega naloga, – = nalog v tem oddelku nima dela. Osveži se ob vsaki spremembi plana.",
      "Pod datumom odpreme je konec plana; rdeč, če se plan konča po roku. Filter Odprti / Vsi in iskanje.",
      "Klik na krovni: če še ni na planu, se izbere za postavitev s klikom na dan; sicer se njegove postavitve poudarijo na planu.",
    ],
  },
  {
    verzija: "22.01",
    datum: "23. 10. 2026",
    spremembe: [
      "Delovni plan - urejanje krovnega: nov stolpec Plan kos - pri vsakem nalogu vpišeš, koliko kosov delamo v tej postavitvi (npr. 40 od 100). Ure postavitve se izračunajo samo za planirane kose.",
      "Preostali kosi ostanejo nerazporejeni: krovni ostane na seznamu z urami preostalih kosov in ga lahko znova povlečeš na plan (nova postavitev vzame samo še preostale kose). Tako en nalog razdeliš na več dni, tednov ali celic.",
      "Ob novem uvozu se izdelani kosi odštejejo od najzgodnejše postavitve naloga.",
      "Delni kosi so označeni: na seznamu krovnih (npr. 40/100 kos), na postavitvi z * in v hover tekstu, v PDF / Word workflowu (40/100 kos) in v Excel izvozu.",
      "Baza: migracija 020_delovni_plan_kosi.sql.",
    ],
  },
  {
    verzija: "21.01",
    datum: "23. 10. 2026",
    spremembe: [
      "Delovni plan: vsak oddelek (Proizvodnja, Montaža, Elektro montaža, Testiranje) ima novo delovno mesto Dodatno delo za delo izven redne proizvodnje (pakiranje elektronik, povezovalni kompleti ...). Ni v dnevni rutini in ne šteje v seštevek oddelka.",
      "Na Dodatno delo lahko povlečeš krovne naloge ali z gumbom + Naloga dodaš prosto nalogo (naziv, ure, začetek, opomba). Proste naloge so temno sive, v PDF / Word workflowu označene kot dodatno delo.",
      "Delovni plan: višje celice in postavitve, večje polje za zaposlene in več razmaka med delovnimi mesti.",
      "Baza: migracija 019_delovni_plan_dodatno_delo.sql.",
    ],
  },
  {
    verzija: "20.03",
    datum: "22. 10. 2026",
    spremembe: [
      "Delovni plan - PDF / Word workflow: namesto roka izdelave so pri vsakem nalogu datumi odprem naročil, ki jih ta nalog pokrije (npr. 16.11, 25.12). Razdelitev je FIFO, enaka kot na Prioritetah: zaloga pokrije najzgodnejša naročila, nalogi po roku izdelave naslednja; potrjena naročila VD200, odpreme VD300 in material. Na koraku je prva odprema; če se plan konča po njej, je korak označen PO ODPREMI (rdeče).",
      "Nova 1. stran PRERAZPOREDITEV ZAPOSLENIH: ena tabela za vse celice (navpično ime celice) - za vsak korak (krovni nalog) in dan število oseb (planirane ure ÷ ure na dan), pod celico zaposleni in prosti ljudje brez naloga. Od 2. strani naprej so koraki po celicah (en list na celico).",
    ],
  },
  {
    verzija: "20.02",
    datum: "21. 10. 2026",
    spremembe: [
      "Prioritete - odpreme VD300: uvozi se celoten izvoz odprem (tudi zaključene, npr. filter od začetka leta). Aplikacija shrani samo odpreme še odprtih naročil in zadnjih 30 dni.",
      "Odprema, zaključena danes, ko se naročilo zapre šele ponoči, ne kaže več Manjka - postavka je V odpremi in ne porabi zaloge drugih naročil (npr. 100-325.1000 na naročilu 202600790).",
      "Opozorilo, če so odpreme uvožene pred naročili ali niso uvožene.",
    ],
  },
  {
    verzija: "20.01",
    datum: "21. 10. 2026",
    spremembe: [
      "Prioritete: nov uvoz Material (.xlsx) - celoten izpis materiala iz ERP se shrani v splošno tabelo spl_material (en zapis na ident, vsak uvoz jo posodobi) in velja za vse strani.",
      "Zaloga, planirana količina DN in rezervacije se računajo iz izpisa materiala, ne več iz VD200 (prosta zaloga v VD200 je v ERP napačna - npr. kitkompleti so kazali -47). Za idente, ki jih v materialu ni, ostane zaloga iz VD200 (oznaka VD200).",
      "Prosto zalogo računa aplikacija sama: zaloga + DN − razpisano kot material na DN − naročila. Pravilo »prosta zaloga ERP < 0 = Manjka« je odstranjeno.",
      "Nova rezervacija: količina, razpisana kot material na delovne naloge (npr. peč z zaloge za predelavo), se najprej odšteje od zaloge; če zaloga ne zadošča, zmanjša prihod iz naloga. Po artiklih nov stolpec Za DN, pri nalogu Material za DN.",
      "Po artiklih: v podrobnostih izračun proste zaloge in prosta zaloga ERP; opozorilo, ko se naročeno v ERP in v VD200 razlikuje ali sta izvoza uvožena več kot dan narazen.",
      "Sync s serverja: dodana datoteka material.xlsx. Baza: migracija 018_spl_material.sql.",
    ],
  },
  {
    verzija: "19.01",
    datum: "20. 10. 2026",
    spremembe: [
      "Delovni plan: izvoz workflowa v PDF (za tisk in obešanje na celico) - vsako delovno mesto vedno na enem listu (do 3 koraki v vrsti, do 6 na list; več korakov ali nalogov se sorazmerno pomanjša), oštevilčeni koraki (krovni nalog, dan in datum začetka in konca po planu, ure, rok izdelave, naročnik, nalogi s celim nazivom), povezani s puščicami. Cel krovni ima zeleno oznako (VSI NALOGI 4/4), delni oranžno (VKLJUČENI NALOGI 2/6), konec po roku je rdeč.",
      "Delovni plan: isti workflow tudi v Wordu (.docx) za popravke in dopise. Workflow zajame prikazane tedne.",
      "Izvoz z izbiro formata: namesto več gumbov za isti izvoz je izbira formata in en gumb Prenesi (Delovni plan: PDF / Word / Excel, Prioritete: Excel / TXT, Auditi in Gemba walk: PDF / e-mail). Zadnji izbran format si brskalnik zapomni.",
    ],
  },
  {
    verzija: "18.01",
    datum: "20. 10. 2026",
    spremembe: [
      "Delovni plan: v postavitvi krovnega naloga (klik na postavitev) lahko z X izključiš posamezne naloge - na diagramu ostane krovni z oznako vključenih nalogov (npr. 2/7), ure se računajo samo iz vključenih nalogov.",
      "Izključeni nalogi ostanejo v seznamu krovnih (ostane x/y nalogov) - ponovna postavitev istega krovnega zajame samo še nerazporejene naloge. Nalogi, ki so že v planu, so v seznamu označeni s kljukico.",
      "Ure postavitve se po vsakem uvozu nalogov preračunajo iz vključenih nalogov (izdelano se odšteje); ročni vnos ur ostane kot možnost (Ročno vpisane ure). Excel izvoz plana ima stolpec Nalogi.",
      "Baza: migracija 017_delovni_plan_nalogi.sql (stolpca nalogi in rocne_ure; obstoječe postavitve ostanejo z ročnimi urami).",
    ],
  },
  {
    verzija: "17.02",
    datum: "19. 10. 2026",
    spremembe: [
      "Telefon: glava aplikacije ni več širša od zaslona (manjši logo, gumb Izhod kot ikona) - gumb Izhod in plavajoči gumb Nov audit sta spet na zaslonu.",
      "Stran se na telefonu ne more več razširiti čez rob zaslona; preklopniki filtrov (npr. Odprte / Zamuja / Vse) se po potrebi drsijo.",
      "KPI auditov: odstranjena pokritost oddelkov (kartica, tabela in nastavitev).",
    ],
  },
  {
    verzija: "17.01",
    datum: "19. 10. 2026",
    spremembe: [
      "Auditi - ugotovitve: vrsta (Nevarno, Neskladnost, Opažanje, Predlog izboljšave, Dobra praksa), prioriteta A / B / C, ki sama nastavi rok (1 / 7 / 30 dni), in Rešeno na mestu (akcija se zapiše in zapre).",
      "Ocena akcije: velikost napake / škode 1-5, pomembnost za vodstvo 1-5 (pomen = velikost × pomembnost), ocena prihranka €/leto in cena ukrepa (povračilo v mesecih).",
      "Slike akcije PRED in PO (kamera telefona); za zaprtje akcije je potrebna slika PO ali opis rezultata.",
      "Hitro preverjanje odprtih akcij oddelka na auditu: Še odprto (komentar, nov rok) / Izvedeno / Preverjeno z enim klikom, komentar se doda k rezultatu z datumom.",
      "Nova stran Nastavitve auditov: oddelki (barva, vodja, e-mail, aktiven), teme, vprašanja in tipični ukrepi (dodaj, popravi, premakni, odstrani), cilji KPI in roki prioritet. Vodja oddelka je predlagan kot odgovoren in naveden v PDF.",
      "Nov zavihek KPI: auditi na teden, zamujene akcije, pravočasno zaprte, ocenjen prihranek; graf odprtih in zamujenih akcij, ugotovitve po oddelku in vrsti, matrika pomena, najpogostejše teme, top 10 akcij in akcije po odgovornih.",
      "Telefon: zavihki delov audita, spodnja vrstica Slika / + Ugotovitev / Shrani, okna čez cel zaslon z vedno vidnim gumbom Shrani, kartice namesto tabel, plavajoč gumb Nov audit, večja polja (brez povečevanja strani na iPhonu), osnutek audita se sproti hrani v brskalniku.",
      "Tipičen ukrep v vprašanjih odpre novo ugotovitev s tem ukrepom. Excel izvoz tudi na zavihku Akcije. PDF in e-mail z vrsto, prioriteto, oceno, slikami ugotovitev in pohvalami (dobre prakse).",
      "Baza: migracija 016_auditi_nastavitve_ocena.sql (šifranti oddelkov, tem, vprašanj, nastavitve; novi stolpci akcij in slik).",
    ],
  },
  {
    verzija: "16.01",
    datum: "19. 10. 2026",
    spremembe: [
      "Nov modul Management (prvi v meniju in na domači strani) z razdelkom Rutinsko delo.",
      "Nova stran Auditi (/management/auditi): splošni gemba walki vodstva po oddelkih - tabela izvedenih auditov (filtri oddelek, status, iskanje, Excel) z gumbom Nov audit in zavihek Akcije (akcije vseh auditov po oddelkih).",
      "Nov audit se odpre na svoji strani: datum, oddelek (Proizvodnja, Montaža, Skladišče, Logistika, Kakovost, Tehnologija), tema oddelka, področje, izvajalec, udeleženci; zapisnik, vodič, vprašanja po oddelku in temi (dodajanje / odstranjevanje lastnih vprašanj), časovnik, prazni števci, akcije, slike, tabla / skice, povpraševanja, PDF in e-mail - enake funkcije kot pri Produktivnosti.",
      "Baza: migracija 015_management_auditi.sql (tabele fp_aud_audit, fp_aud_akcije, fp_aud_priloge, fp_aud_vprasanja; datoteke v mapi aud/).",
      "Priloge, vprašanja, časovnik, števci in PDF / e-mail so skupne komponente Produktivnosti in Auditov (popravek se prenese v oba modula).",
    ],
  },
  {
    verzija: "15.01",
    datum: "19. 10. 2026",
    spremembe: [
      "Nova testna stran /test: sync izvozov (nalogi, naročila VD200, odpreme VD300) iz mape na serverju \\\\rokadasrv\\RISPSQL$\\Dokumentacija\\Podatki za aplikacije.",
      "Nova komponenta ikona Sync: krogec stanja (zelena = sinhronizirano, modra = sync v teku, rdeča = ni sinhronizirano), klik pokaže datoteke strani s časom izvoza na serverju in časom zadnjega uvoza ter gumb Sync. Po izbiri samodejni sync ob prihodu na stran.",
      "Deluje samo, ko aplikacija teče na strežniku v omrežju podjetja (lokalno), ne na Vercelu.",
      'Popravek: nalog s Krovni DN = 0 (izvoz pri nalogu brez krovnega) ni več prikazan kot krovni nalog "0" (grupiranje po krovnih, TXT).',
    ],
  },
  {
    verzija: "14.01",
    datum: "19. 10. 2026",
    spremembe: [
      'Prioritete nalogov: nov prikaz "Grupiraj po krovnih nalogih" - krovni nalogi razvrščeni po prvi odpremi (najzgodnejša med njegovimi nalogi), v vsakem krovnem nalogi po prvi odpremi. Nalog brez krovnega je samostojna skupina. Rok naloga ne določa vrstnega reda, nalog, ki ne bo pravočasno končan, ima oznako "zamuja".',
      'Grupiran prikaz ima svoj TXT za vodjo montaže (krovni → nalog, količina, ident, naziv, kupci z datumom odpreme) in Excel s stolpcem "Prva odprema krovnega". TXT v Odpremah po tednih ostaja nespremenjen.',
    ],
  },
  {
    verzija: "13.03",
    datum: "15. 10. 2026",
    spremembe: [
      "Tabla izboljšav: na začetku vrstice krogec stanja - zelen s kljukico = akcija izvedena (vidno na telefonu brez drsenja do stolpca Status).",
      "Koledar gemb na telefonu: razprt je samo trenutni mesec, ostali so zloženi (pike pokažejo stanje tednov) in se razprejo s klikom. Na tablici in monitorju ostane prikaz vseh mesecev.",
    ],
  },
  {
    verzija: "13.02",
    datum: "14. 10. 2026",
    spremembe: [
      "Popravek: vnosna polja števil (cilji KPI, družine, akcije, normativi, zasedenost) ne pišejo več ločila tisočic - 10.000 se ob ponovnem shranjevanju ni več spremenilo v 10.",
      "Produktivnost: graf KPI 3 kaže točke skrajšano (40k) kot KPI 2.",
      'E-mail gembe: tedenska tema v zadevi, povezava do zapisnika v aplikaciji, večja pisava, naslov "Nove akcije", krepka odgovorni in rok, poziv, naj odgovorni javijo, ko akcijo zaključijo.',
      "Zapisnik gembe: odstranjeno orodje KPI tedna; predlog teme se skrije, ko je tema izbrana; ko je tema izbrana, so ostale teme pod vprašanji skrite (gumb Prikaži ostale teme).",
      "Vprašanja: gumb Dodaj vprašanje (zelen +) v vsaki skupini in odstranjevanje vprašanj (koš). SQL: 014_produktivnost_vprasanja.sql.",
      "Tablica: naslov strani se ne stiska več v eno besedo na vrstico - gumbi se prelomijo v novo vrsto.",
      "Koledar gemb: legenda barv tem tedna (krogec levo zgoraj v tednu).",
    ],
  },
  {
    verzija: "13.01",
    datum: "13. 10. 2026",
    spremembe: [
      "Produktivnost: stran ima zavihka - Koledar (privzet: koledar gemb in tabla izboljšav) in KPI (grafi in statistika).",
      "Nov KPI 5 Faktor investicije: letni prihranek izvedenih akcij / investirano (enkratni stroški teh akcij); cilj 1,5 (100 € → 150 € na leto).",
      "KPI kartice so manjše - vseh 5 grafov v eni vrsti na monitorju; krajša besedila.",
      "Statistika v zavihku KPI: potencial, akcije, doslednost, strošek ukrepov in tabela akcij po vrsti izgube.",
      "SQL: 013_produktivnost_faktor_investicije.sql (cilj faktorja v nastavitvah leta).",
    ],
  },
  {
    verzija: "12.01",
    datum: "13. 10. 2026",
    spremembe: [
      "Produktivnost: na prvi strani 4 KPI-ji z grafi - 1. izvedene gembe (%), 2. prihranek €/leto, 3. prihranek dela h/leto, 4. zmanjšanje normativov (%); cilji po letih (2026 od 42. tedna: 80 %, 10.000 €, 40 h, 10 %; 2027: 80 %, 50.000 €, 200 h, 10 %).",
      "Kalkulator prihranka: 2 vpisa - čas (min/kos) in material (€/kos); čas × urna postavka + material = €/kos, × letna količina družine = €/leto in h/leto.",
      "Akcija ima družino pečic (in po potrebi lastno letno količino); tabla izboljšav kaže min/kos, €/kos in €/leto.",
      "Novo okno Družine: letna količina in cilj zmanjšanja normativa po družini, povprečni normativ ob izhodišču in zdaj, prihranek h/leto zaradi nižjega normativa.",
      "Posnetki normativov: izhodišče 13. 10. 2026 (migracija 012), gumb Nov posnetek shrani trenutno stanje; KPI 4 primerja normative ident z identom.",
      "Pod grafi kazalniki: potencial odprtih akcij (€ in h), akcije, doslednost, strošek ukrepov s povračilom. Nastavitve: cilji leta, začetni teden gemb, urna postavka.",
      "PDF in e-mail gembe prikazujeta prihranek v min/kos, €/kos in €/leto.",
    ],
  },
  {
    verzija: "11.01",
    datum: "13. 10. 2026",
    spremembe: [
      "Gemba (teden): izvoz poročila - gumb PDF (prenos) in gumb E-mail (Outlook .eml s PDF v priponki in osnovnimi podatki v besedilu).",
      "PDF po vrsti: osnovni podatki (teden, datum, čas začetka, trajanje, celica, udeleženci, tema), zapisnik z meritvami operacij, števci, KPI tedna in oceno prihranka, celotna tabla izboljšav, priloge (slike, skice, povpraševanja).",
      "Časovnik gembe shrani uro začetka in trajanje (ob pavzi) - prikazano v PDF in e-mailu.",
      "Prilagojeno za pečice (1-2 h na kos): štoparica meri posamezne operacije, KPI je tedenski (človek-ure / dobre pečice v tednu) in se ne meri na gembi.",
    ],
  },
  {
    verzija: "10.03",
    datum: "13. 10. 2026",
    spremembe: [
      "Časovnik gembe in štoparica: številke ob zagonu ne utripnejo več in ob ponovnem zagonu ne skočijo nazaj.",
      "Časovnik gembe: odstranjen gumb za vpis trajanja v zapisnik (za beleženje časa dogodka je gumb Ura ob zapisniku).",
    ],
  },
  {
    verzija: "10.02",
    datum: "13. 10. 2026",
    spremembe: [
      "Tabla za skiciranje: poteza se pokaže takoj, ko dvigneš prst (prej je včasih izginila do naslednjega dotika).",
      "Tabla je hitrejša pri veliko potezah (ozadje in risba se ne rišeta znova ob vsakem premiku), hitri gibi so gladkejši, drugi prst ali dlan med potezo ne pokvari risbe.",
    ],
  },
  {
    verzija: "10.01",
    datum: "13. 10. 2026",
    spremembe: [
      "Rutina ima podmeni: Rutina vodij (dosedanja dnevna rutina) in Produktivnost (nova stran).",
      "Produktivnost: tedenski Gemba walk - koledar tednov (zaključena / v delu / ni izvedena), kazalniki prihranka, graf prihranka in človek-ur na kos, tabla vseh akcij, nastavitve (urna postavka, tedni, cilj).",
      "Zapisnik tedna: podatki gembe (datum, celica, udeleženci, tema tedna s predlogom), velik zapisnik, vodič gembe po korakih, vprašanja po 10 temah izgub (klik vstavi vprašanje v zapisnik), orodja (časovnik, štoparica ciklov, števci, KPI človek-ure / dober kos, kalkulator prihranka).",
      "Tabla izboljšav: akcije s problemom, ukrepom, izgubo, odgovornim, rokom, statusom, oceno prihranka (h/teden, EUR/leto) in rezultatom; odprte akcije prejšnjih tednov se pokažejo na vsaki gembi; opozorilo nad 3 odprte akcije.",
      "Priloge gembe: slike (več naenkrat), tabla za skiciranje (pero, marker, oblike, puščice, tekst, radirka, mreža, risanje na sliko) in povpraševanja (PDF, Word, Excel, Outlook) s statusom.",
      "Datoteke so v bucketu fp-rutina-slike v mapi prod/ (ločeno od rutin). SQL: 011_produktivnost.sql.",
    ],
  },
  {
    verzija: "9.01",
    datum: "12. 10. 2026",
    spremembe: [
      "Prioritete: nov zavihek Zasedenost naročil - ure po normativu za del naročil, ki ni na zalogi ali v odpremi, po tednih (datum odpreme - rezerva) v primerjavi z razpoložljivostjo iz Zasedenosti.",
      "Pod pregledom tabela postavk izbranega tedna z urami P / M / E / T; veljajo isti filtri kot na Prioritetah (grupa, iskanje, statusi, nepotrjena naročila, vsi identi) in Excel izvoz.",
      "Zasedenost in Zasedenost naročil uporabljata iste gradnike pregleda; vrstica Skupaj pokaže tudi presežek / primanjkljaj ur.",
    ],
  },
  {
    verzija: "8.03",
    datum: "12. 10. 2026",
    spremembe: [
      "Zasedenost: filtri tabele nalogov (iskanje, Normativ, oddelki, razvrščanje) ostanejo nespremenjeni ob kliku na drug teden.",
      "Zasedenost: razpoložljivost se računa s 7 h/dan na osebo (prej 6,5 h).",
    ],
  },
  {
    verzija: "8.02",
    datum: "12. 10. 2026",
    spremembe: [
      'Zasedenost: checkbox "Samo brez normativa" zamenjan s preklopnikom Normativ: Vsi / Brez normativa (število) / Z normativom. Z normativom skrije naloge brez normativa.',
    ],
  },
  {
    verzija: "8.01",
    datum: "09. 10. 2026",
    spremembe: [
      "Prioritete: nov uvoz Odpreme VD300 (tretje polje za uvoz). Postavka naročila, za katero je v VD300 izdana dobavnica, dobi status V odpremi in ne porabi zaloge matičnega skladišča (oprema je že vzeta z zaloge).",
      'Status naročila VD200 "V odpremi" se ne upošteva več - tako naročilo je še odprto in se pokriva normalno (zaloga, nalogi).',
      'Pokritje pokaže "v odpremi" s številko dobavnice; pogled po artiklih ima stolpec V odpremi; TXT sporočilo izpiše "v odpremi".',
      "Ob uvozu VD300 opozorilo za postavke s statusom Pripravljena odprema / Priprava blaga brez dobavnice (štejejo se še na zalogi).",
    ],
  },
  {
    verzija: "7.03",
    datum: "09. 10. 2026",
    spremembe: [
      "Prioritete: nov status V odpremi (naročila s statusom VD200-V odpremi) - enakovreden Na zalogi, privzeto skrit; prikažeš ga s klikom na kartico.",
      "Oznaka V odpremi pri naročilu je zelena (kot status).",
    ],
  },
  {
    verzija: "7.02",
    datum: "09. 10. 2026",
    spremembe: [
      "Vodja operacij: 3 grafi (Proizvodnja, Skladišče, Tehnologija + razvoj) namesto 8; podrobna področja so zdaj cilji pod grafom (npr. Organizacija: jasne prioritete, ...).",
      "Change management: manjši grafi in kartice - 3 v vrsti na monitorju (2 na tablici, 1 na telefonu).",
      "Cilji pod grafom v enem stolpcu, pričakovanja se pokažejo samo, če so vpisana.",
    ],
  },
  {
    verzija: "7.01",
    datum: "09. 10. 2026",
    spremembe: [
      "Change management: zavihka Vodji proizvodnje in montaže ter Vodja operacij.",
      "Vodja operacij ima 8 področij v treh sklopih: Proizvodnja (organizacija, produktivnost, oprema), Skladišče (organizacija, izdaja, prevzemi materiala) ter Tehnologija + razvoj (sodelovanje, prototipi).",
      "Sklopi so ločeni z naslovom v barvi sklopa in tanko črto; v oknu za vpis tedna je nad področjem izpisan sklop.",
      "Grafi so nižji, razlaga barv črt je v hover tekstu legende (čistejši pogled).",
    ],
  },
  {
    verzija: "6.03",
    datum: "09. 10. 2026",
    spremembe: [
      "Aplikacija je zaklenjena: brez prijave (e-mail + geslo) se pokaže samo prijavno okno.",
      "Izhod odjavi uporabnika; prijavljeni uporabnik je izpisan v glavi.",
      "Baza dovoli branje in pisanje samo prijavljenim uporabnikom (migracija 006).",
    ],
  },
  {
    verzija: "6.02",
    datum: "09. 10. 2026",
    spremembe: [
      "Change management prenovljen: 7 grafov (eden na področje), na vsakem dve črti - vodja proizvodnje (modra) in vodja montaže (oranžna). Svetel odsek = napredek, temen črtkan = nazadovanje, siv = brez spremembe.",
      "Grafi v slogu Excela: siv preliv, senca, točke z vrednostjo; os do cilja 40 % in črta pričakovanega tempa v 13 tednih.",
      "Področja obarvana po infografiki Upravljanje sprememb; pod grafom cilj, na čem se dela in pričakovanja (urejanje s svinčnikom).",
      "Tabela vpisov pod vsakim grafom (zložljiva) z razvrščanjem po stolpcih; na vrhu glavno sporočilo in povzetek po vodjih z gumbom Vpiši teden.",
      "Prioritete: tabela odprem ima standardno temno glavo in razvrščanje po stolpcih (znotraj naročila); Excel izvoz upošteva razvrščanje.",
    ],
  },
  {
    verzija: "6.01",
    datum: "09. 10. 2026",
    spremembe: [
      "Nov razdelek Management in stran Change management: tedenski napredek vodje proizvodnje in vodje montaže na 7 področjih (plan dela, ljudje, rutina in sestanki, pomoč, organizacija, napredek, odnos do dela).",
      "Za vsako področje mali graf, ki se riše teden po tednu od 5. 10. 2026 (0 %); hover / tap pokaže spremembo, skupno vrednost in komentar.",
      "Vpis tedna za vsa področja naenkrat: sprememba v % (hitri gumbi -1 do +1) in obvezen komentar; vpis lahko kasneje popraviš.",
      "Klik na graf odpre tabelo vseh vpisov področja. Sekcija Vodja operacij je pripravljena za lastna področja.",
    ],
  },
  {
    verzija: "5.07",
    datum: "09. 10. 2026",
    spremembe: [
      "Meni: moduli (Proizvodnja, Skladišče) so zložljivi bloki z rahlo svetlejšim ozadjem; vsebina modula je zamaknjena desno.",
      "Modul trenutne strani je vedno razprt, ostale razpreš s klikom - meni ostane pregleden tudi na telefonu in tablici.",
    ],
  },
  {
    verzija: "5.06",
    datum: "09. 10. 2026",
    spremembe: [
      "Leva navigacija razdeljena na razdelke: Rutinsko delo (Rutina), Planiranje (Zasedenost, Prioritete) in Podatki proizvodnje (Normativi); v Skladišču Rutinsko delo (Rutina).",
      "Razdelki v meniju ločeni z oranžnim naslovom in tanko oranžno črto; meni drsi, če je postavk veliko.",
      "Domača stran prikazuje kartice po istih razdelkih.",
    ],
  },
  {
    verzija: "5.05",
    datum: "08. 10. 2026",
    spremembe: [
      "Navodila preseljena v skupni repo FINES_Standardi (enaka za vse Fines aplikacije).",
      "Barve gumbov po novem pravilu: izvoz (Excel, CSV, TXT, predloga), prenos .txt in Izhod so oranžni; bel ostane samo za prikaz (nazaj, naprej, prekliči).",
      "Puščice za listanje (tedni, meseci, strani) in nastavitve so beli okrogli gumbi z obrobo.",
      "Normativi: gumb Prikaži (ponovno prikaže skrite) je zelen.",
      "Rutina: enoten izbirnik DA/NE in lestvica ocen 1-5 (obarvane stopnje do izbrane, desno opis ocene).",
      "Napake pri uvozu normativov in skupni spremembi v enotnem rdečem obvestilu.",
    ],
  },
  {
    verzija: "5.04",
    datum: "07. 10. 2026",
    spremembe: [
      "Prioritete: izvoz v Excel za vsak zavihek posebej (odpreme, prioritete nalogov, artikli) - izvozi se to, kar je na zaslonu.",
      "Nov TXT izvoz odprem za montažo (Teams sporočilo): datum, količina, ident, naziv, kupec in krovni nalog; kopiraj ali prenesi .txt.",
      "Filtri na vseh straneh poravnani: naslovi v svoji vrstici nad polji, vsa polja in gumbi enake višine v isti vrsti.",
      "Checkbox filtri v okvirju enake višine kot ostala polja (vklopljen oranžen).",
    ],
  },
  {
    verzija: "5.03",
    datum: "07. 10. 2026",
    spremembe: [
      "Prioritete nalogov: vrstici sklopov (Zamuja, Po prvi odpremi) bolj vidni - izrazitejše ozadje in barvna črta levo.",
      "Vse tabele s temno glavo imajo zaobljene kote (glava zgoraj, zadnja vrstica spodaj).",
      "Navodila: pravilo usklajevanja komponent po celotnem projektu.",
    ],
  },
  {
    verzija: "5.02",
    datum: "07. 10. 2026",
    spremembe: [
      "Enotno polje za uvoz datotek: sivo (ni podatkov), modro (nalaganje), zeleno (naloženo), ikona stanja v desnem zgornjem kotu.",
      "Kartice statusov na Prioritetah: jasno vidno vklopljeno (barvna obroba, ozadje, kljukica) in hover.",
      "Pogledi Prioritet so zavihki nad filtri; pod njimi filtri izbranega pogleda, Izvoz v desnem zgornjem kotu.",
      "Prioritete nalogov razdeljene na sklopa: Zamuja (pospeši) in Po prvi odpremi.",
      "Vse tabele s temno glavo (Prioritete, Zasedenost, Normativi): razvrščanje s klikom na stolpec in glava, ki ostane vidna pri drsenju.",
      "Navodila: nov razdelek Standardne komponente v app_instructions.md.",
    ],
  },
  {
    verzija: "5.01",
    datum: "07. 10. 2026",
    spremembe: [
      "Nov zavihek Prioritete (prvi osnutek): uvoz izvoza naročil izvozvd200.xlsx z drag & drop (zgoraj desno).",
      "Delovni nalogi se ne uvažajo ponovno - uporabi se zadnji uvoz iz Zasedenosti (lahko se uvozi tudi tu, velja za obe strani).",
      "Zaloga in nalogi se razdelijo po naročilih po datumu odpreme: kaj gre z zaloge, iz katerega naloga, kaj manjka.",
      "Statusi: Manjka, Nalog zamuja, Nedorečeno, V proizvodnji, Na zalogi (pravila iz Excela + roki nalogov).",
      "Pogled Odpreme po tednih (kot pivot), Prioritete nalogov (prodano / prosto, predlog za vodjo montaže) in Po artiklih.",
      "Opomba in oznaka pregledano za vsako postavko (ostane tudi po novem uvozu); izvoz v Excel.",
      "SQL 005: fp_pri_uvozi, fp_pri_postavke, fp_pri_opombe.",
    ],
  },
  {
    verzija: "4.01",
    datum: "06. 10. 2026",
    spremembe: [
      "Zasedenost v levem meniju se razpre v podmeni: Pregled zasedenosti (dosedanja stran) in Delovni plan.",
      "Nova podstran Delovni plan: ločen pogled za proizvodnjo, montažo, elektro in testiranje (vsak oddelek svoja delovna mesta iz rutine).",
      "Seznam krovnih nalogov iz zadnjega uvoza: število nalogov, potrebne ure oddelka po normativih, rok, nerazporejene ure.",
      "Krovni nalog povlečeš (ali klikneš in izbereš dan) na delovno mesto - plan se raztegne čez toliko dni, kolikor je delovnih ur.",
      "Število zaposlenih na delovnem mestu za vsak dan (privzeto po delovnem mestu); kapaciteta = zaposleni × ure na dan.",
      "Zasedenost po dnevih za vsako delovno mesto in oddelek skupaj; opozorilo, če plan konča po roku izdelave.",
      "Urejanje postavitve (delovno mesto, začetek, ure, opomba), premik z vlečenjem, odstranitev in izvoz plana v Excel.",
      "SQL 004: fp_plan_postavitve, fp_plan_zaposleni in privzeto število zaposlenih na delovnem mestu.",
    ],
  },
  {
    verzija: "3.04",
    datum: "06. 10. 2026",
    spremembe: [
      "Zasedenost: v tabeli nalogov gumbi Proizvodnja, Montaža, Elektro, Testiranje za filter po oddelkih (normativ > 0).",
      "Nalogi brez normativa so ne glede na filter vedno prikazani (z opozorilom).",
    ],
  },
  {
    verzija: "3.03",
    datum: "06. 10. 2026",
    spremembe: [
      "Normativi: gumb Spremeni normative za več izbranih hkrati (prazno polje = ne spremeni).",
      "Pravilo: skupni normativ je vedno enak vsoti oddelkov (sprememba oddelka preračuna skupni, sprememba skupnega sorazmerno razdeli oddelke).",
      "Enkraten popravek 148 normativov, kjer so se deleži družine sešteli v 101 % (SQL 003) in pravilo v bazi.",
      "CSV uvoz upošteva isto pravilo; normativ_skupni ni več obvezen stolpec.",
    ],
  },
  {
    verzija: "3.02",
    datum: "06. 10. 2026",
    spremembe: [
      "Zasedenost: klik na kodo brez normativa odpre Normative z novo vrstico (ident in naziv že vpisana).",
      "Normativi: med vpisom družine in velikosti novega normativa se tabela sproti filtrira na primerljive normative.",
      "Prikaz povprečja primerljivih normativov (skupni, P, M, E, T) in gumb Nazaj na zasedenost.",
    ],
  },
  {
    verzija: "3.01",
    datum: "05. 10. 2026",
    spremembe: [
      "Nov zavihek Zasedenost: pregled po delovnih tednih (pon–ned) za proizvodnjo, montažo, elektro in testiranje.",
      "Uvoz nalogov z drag & drop (.xlsx izvoz delovnih nalogov); prikazan je zadnji uvoz.",
      "Število zaposlenih in delovni dnevi se vnašajo za vsak teden posebej; privzete vrednosti po oddelkih.",
      "Tabela nalogov izbranega tedna z iskanjem in izvozom v Excel; opozorilo za naloge brez normativa.",
      "Nov zavihek Normativi: urejevalna tabela s filtri (ident, naziv, družina - večkratni izbor, velikost, barvanje).",
      "Multiselect z izbiro vseh, skrivanje normativov, izvoz in CSV uvoz z navodili (gumb i).",
      "Splošne tabele normativov spl_normativi in spl_druzine (za uporabo v vseh projektih).",
    ],
  },
  {
    verzija: "2.01",
    datum: "05. 10. 2026",
    spremembe: [
      "Rutina: zavihek prikaže samo mesečni koledar z navigacijo (mesec nazaj/naprej, Danes).",
      "Klik na dan odpre novo podstran z rutino izbranega dne; gumb Koledar/Nazaj vrne na koledar istega meseca.",
      "Današnji dan je na koledarju obarvan modro (pika v kotu prikazuje status).",
      "Opozorilo pred odhodom s strani, če obstajajo neshranjene spremembe.",
      "Odstranjeni testni ključi iz .env.example.",
    ],
  },
  {
    verzija: "1.01",
    datum: "05. 10. 2026",
    spremembe: [
      "Nov projekt Fines - Production (Next.js + Supabase, Vercel).",
      "Domača stran in leva navigacija: Proizvodnja in Skladišče s podzavihki.",
      "Rutina proizvodnje prenesena iz Power Appa (delovna mesta, ocene, komentar, fotografije, odstopanja).",
      "Rutina skladišča prenesena iz Power Appa (kontrolne točke DA/NE in procent, časovne izgube, fotografija).",
      "Mesečni koledar s statusom rutine (OK / odstopanje / neizpolnjeno).",
      "Zavihka Zasedenost in Prioritete pripravljena (v izdelavi).",
      "SQL shema s predpono fp_, brez brisanja podatkov (visible).",
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].verzija;
