# Izvoz Teams klepeta – 2. DEL: slike

Nadaljevanje toka **Teams izvoz klepeta** (Power Automate). 1. del (sporočila → `teams_chat.json`) že deluje.

## Ključni podatki in pravila (naučeno pri 1. delu)

- **ID klepeta:** `19:356288c85a984752bdd0bf1728d376d4@thread.v2`
- Konektor *Microsoft Teams → Send a Microsoft Graph HTTP request* sprejme **samo URI-je, ki se začnejo z `/me/`, `/teams/` ali `/users/`**. Golih `/chats/...` ne sprejme (vrne *Bad request*). Zato povsod spodaj uporabljaj **`/v1.0/me/chats/...`**.
- Vsaki Graph akciji v **Settings** nastavi **Retry policy = None** in **Action timeout = `PT1M`**, da napako vidiš takoj.
- Akcija **Terminate** ni dovoljena znotraj zanke *Do until*.
- Imena akcij vpisuj natanko tako, kot piše spodaj (brez presledkov). Izrazi se sklicujejo nanje.
- Izraze vnašaš prek ikone **fx** (ali `/` → *Insert expression*).

## Kam dodaš korake

Nove korake dodaš **med zanko `Do until` in akcijo `Create file`** (ki zapiše `teams_chat.json`).

---

## Korak 11: Zanka čez vsa sporočila
1. Pod zanko *Do until* klikni **+** → **Apply to each**.
2. Preimenuj v: **`Za_vsako_sporocilo`**
3. *Select an output from previous steps*, izraz:
   ```
   variables('vse')
   ```

## Korak 12: Ali ima sporočilo sliko? (znotraj `Za_vsako_sporocilo`)
1. **+** → **Condition**
2. Pogoj:

   | Levo | Operator | Desno |
   |---|---|---|
   | izraz: `string(items('Za_vsako_sporocilo')?['body']?['content'])` | **contains** | `hostedContents` (navadno besedilo) |

Koraki 13–16 gredo v vejo **True**. Veja *False* ostane prazna.

## Korak 13: Seznam slik v sporočilu (veja True)
1. **+** → **Microsoft Teams** → **Send a Microsoft Graph HTTP request**
2. Preimenuj v: **`Graph_Seznam_Slik`**
3. Settings: Retry policy **None**, Action timeout `PT1M`
4. Izpolni:

   | Polje | Vrednost |
   |---|---|
   | URI | `https://graph.microsoft.com/v1.0/me/chats/19:356288c85a984752bdd0bf1728d376d4@thread.v2/messages/` + izraz `items('Za_vsako_sporocilo')?['id']` + `/hostedContents` |
   | Method | **GET** |

   Besedilo napišeš do `/messages/`, prek **fx** vstaviš izraz in na koncu dopišeš `/hostedContents`.

## Korak 14: Zanka čez slike (pod `Graph_Seznam_Slik`)
1. **+** → **Apply to each**
2. Preimenuj v: **`Za_vsako_sliko`**
3. *Select an output*, izraz:
   ```
   body('Graph_Seznam_Slik')?['value']
   ```

## Korak 15: Prenos slike (znotraj `Za_vsako_sliko`)
1. **+** → **Microsoft Teams** → **Send a Microsoft Graph HTTP request**
2. Preimenuj v: **`Graph_Slika`**
3. Settings: Retry policy **None**, Action timeout `PT1M`
4. Izpolni:

   | Polje | Vrednost |
   |---|---|
   | URI | `https://graph.microsoft.com/v1.0/me/chats/19:356288c85a984752bdd0bf1728d376d4@thread.v2/messages/` + izraz `items('Za_vsako_sporocilo')?['id']` + `/hostedContents/` + izraz `items('Za_vsako_sliko')?['id']` + `/$value` |
   | Method | **GET** |

## Korak 16: Shrani sliko (znotraj `Za_vsako_sliko`)
1. **+** → **OneDrive for Business** → **Create file** (priporočeno namesto SharePointa, ker klepet ni za vse člane strani)
2. Izpolni:

   | Polje | Vrednost |
   |---|---|
   | Folder Path | `/teams_slike` |
   | File Name | izraz: `concat(items('Za_vsako_sporocilo')?['id'], '_', guid(), '.png')` |
   | File Content | dinamična vsebina → **Body** iz `Graph_Slika` |

## Korak 17: Shrani in preizkusi
1. **Save** → **Test** → **Manually** → **Run flow**.
2. Na OneDrivu preveri mapo `teams_slike` in odpri nekaj slik.

### Če se kaj zatakne

| Težava | Rešitev |
|---|---|
| Slike se ne odprejo (pokvarjene) | V koraku 16 File Content zamenjaj z izrazom `base64ToBinary(body('Graph_Slika')?['$content'])` |
| *Bad request* / URI ni podprt | Preveri, ali URI vsebuje `/me/chats/` |
| *Action not found* v izrazu | Ime akcije se ne ujema (`Za_vsako_sporocilo`, `Za_vsako_sliko`, `Graph_Seznam_Slik`, `Graph_Slika`) |
| Ni nobene slike | Odpri zgodovino zagona → preveri, ali je Condition kdaj *True* |

Če nič ne pomaga, pošlji Claudu posnetek zavihka *Outputs* akcije `Graph_Slika` ali izvoz toka (.zip).

---

## 3. DEL: Priložene datoteke (ročno)
Datoteke, poslane kot priponke (PDF, Excel …), tok ne pobere:
1. V Teams odpri klepet → zgoraj zavihek **Datoteke** (*Files*).
2. Označi vse → **Prenesi** (*Download*).

---

## Predaja Claudu
1. `teams_chat.json`, mapo `teams_slike` in priponke prenesi v eno mapo, npr.
   `C:\Users\matjaz.muzar\Documents\teams_izvoz\`
   (izven repozitorija `FINES_Production`, da se ne commita).
2. Claudu pošlji pot do mape in povej, kaj naj s pogovorom naredi.
   Ime vsake slike se začne z ID-jem sporočila, zato jo Claude poveže z ustreznim sporočilom.
3. Datoteke s SharePointa (*fi_operativa → Dokumenti v skupni rabi*) po prenosu izbriši.
