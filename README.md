# Osebni organizator

Sodoben osebni organizator v slovenščini. Deluje na telefonu, tablici in računalniku, tudi brez internetne povezave, in se neposredno poveže z Google storitvami. Brez strežnika, brez naročnine, brez gradnje (čisti HTML, CSS in JavaScript).

## Kaj zna

| Razdelek | Funkcije |
| --- | --- |
| **Danes** | vnos opravila, zapiska ali dogodka z enim poljem; dogodki in opravila v enem seznamu po uri; vreme za samodejno zaznan kraj |
| **Opravila** | projekti, prioritete, oznake, koraki, ponavljanje, opomniki, seznam in tabla z vlečenjem |
| **Koledar** | mesec, teden, seznam, ponavljajoči dogodki, slovenski prazniki, izvoz .ics |
| **Zapiski** | hitri zapiski, kljukice, barve, oznake, pripenjanje, arhiv, narekovanje, pretvorba v opravilo |
| **Povezave** | skupine, priljubljene, iskanje po spletu, uvoz zaznamkov iz brskalnika |
| **Navade, Fokus, Finance** | nizi dni, časovnik dela in odmora, stroški s proračunom in izvozom CSV |
| **Google** | Koledar in Opravila (dvosmerno), Gmail, Drive, Stiki in rojstni dnevi |

Hitri vnos razume slovensko: `Zobozdravnik v torek ob 15h`, `Smeti vsak torek #dom`, `Plačaj položnice 15.1. !1 @Osebno`.

Bližnjice: `N` hitri vnos, `Ctrl K` iskanje, `1`–`9` razdelki.

## Objava (GitHub Pages)

1. Združi to vejo v `main`.
2. **Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save**.
3. Po minuti ali dveh je organizator na `https://cefizeljbarje.github.io/Osebni-Organozator/`. Na telefonu v meniju brskalnika izberi »Dodaj na začetni zaslon«.

Objavljena stran je javna, tvoji podatki pa ne: shranjeni so v brskalniku in, če ga povežeš, v tvojem Google Drivu.

Lokalno: `npm start`, nato odpri `http://localhost:8080`.

## Povezava z Googlom (enkrat, približno 5 minut)

1. V [Google Cloud Console](https://console.cloud.google.com/projectcreate) ustvari projekt.
2. Vklopi API-je: Google Calendar, Google Tasks, Gmail, Google Drive in People.
3. V [Google Auth Platform](https://console.cloud.google.com/auth/overview) izberi *External* in pod *Audience* dodaj svoj Gmail naslov med testne uporabnike.
4. Pod *Clients* ustvari *Web application*. V *Authorized JavaScript origins* vpiši `https://cefizeljbarje.github.io` (za lokalno rabo še `http://localhost:8080`).
5. *Client ID* prilepi v organizatorju v razdelek **Google** ali za vse naprave v `js/config.js`. Client ID ni skrivnost; *client secret* se ne uporablja in ne sodi v repozitorij.

Google bo ob prvi prijavi opozoril, da aplikacija ni preverjena. To je pri lastni testni aplikaciji pričakovano.

## Android (APK)

Mapa `android/` je ovoj, ki aplikacijo zapakira v samostojen APK. Objavljene spletne strani ne potrebuje. Doda opomnike ob zaprti aplikaciji, Google prijavo prek telefona, narekovanje, bližnjice na ikoni in »Deli → Organizator«.

**Koledar in stiki delujejo brez nastavljanja:** v razdelku **Google** pritisni »Poveži koledar« in »Poveži stike«. Aplikacija uporabi Google Koledar in stike, ki so že na telefonu.

Za Gmail, Drive, Google Tasks in sinhronizacijo med napravami v istem projektu Google Cloud ustvari še odjemalca vrste *Android*. Ime paketa in SHA-1 prikaže aplikacija v razdelku **Google**.

Gradnja (JDK 17 ali novejši, Android SDK 35, Gradle 8.14):

```sh
cd android
ORG_KEYSTORE=/pot/do/organizator.keystore ORG_KEYSTORE_PASS=... gradle assembleRelease
```

Ob vsaki novi različici povečaj `versionCode`. Podpisni ključ shrani na varno in ga nikoli ne dodaj v repozitorij: brez istega ključa posodobitev obstoječe namestitve ni mogoča.

## Dobro je vedeti

- V brskalniku Google prijavo omeji na približno eno uro. Potem klikneš »Poveži Google«; vse ostalo deluje naprej.
- V brskalniku opomniki delujejo, dokler je aplikacija odprta ali v ozadju. Za opomnike ob zaprti aplikaciji shrani dogodek v Google Koledar. V Android aplikaciji delujejo tudi, ko je zaprta.
- Google Tasks pozna samo datum, zato ura, projekt, prioriteta in koraki ostanejo v organizatorju.
- Če isti zapis spremeniš na dveh napravah, obvelja zadnja sprememba.
- Brez Google povezave občasno prenesi varnostno kopijo (Nastavitve → Podatki).
- Zunanje storitve: Open-Meteo (vreme; lokacija zaokrožena na približno 1 km), v brskalniku BigDataCloud (ime kraja) in Google (ikone povezav, možno izklopiti).

## Razvoj

`npm test` preizkusi logiko, `node tests/e2e.cjs` pa celotno aplikacijo v brskalniku s simuliranim Googlom, `node tests/native.cjs` pa Android način (oba potrebujeta Playwright).

Pisava Instrument Sans (OFL), ikone Lucide (ISC).
