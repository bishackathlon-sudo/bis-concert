# BIS!

BIS! e o aplicație web pentru concerte, făcută la hackathonul HACKSTAGE (12–13 decembrie 2026).

Fanul scanează un cod QR, intră fără cont, votează piesa de bis, trimite mesaje pe ecranul mare și primește un card-suvenir pentru Instagram Story. Artistul conduce seara dintr-un panou și primește datele propriilor fani (doar ale celor care și-au dat acordul).

**Aplicația live:** https://bis-concert.web.app

## Trei ecrane, aceleași date în timp real

| Rută | Ecran |
| --- | --- |
| `/s/:nightId`, `/c/:concertId` | Telefonul fanului |
| `/screen/seara/:nightId`, `/screen/:concertId` | Ecranul mare (proiector 16:9) |
| `/admin` | Panoul artistului (fluxul serii în 10 pași, moderare, lumini, giveaway) |
| `/admin/raport/:nightId` | Raportul de după concert, cu export .md pentru AI, CSV și JSON |
| `/sim/:nightId` | Simulare locală a unei seri întregi, doar în browser, fără Firebase |
| `/wrap` | Wrap-ul de final de an al fanului |

## Tehnic

- React 18 + Vite 5, CSS simplu, fără framework de UI
- Firebase pe planul gratuit Spark: Firestore, Authentication (anonim pentru fani, email + parolă pentru admin), Hosting
- Fără Cloud Functions și fără Storage: toată logica rulează în client, protejată de regulile din `firestore.rules`
- Intrările și voturile se numără în mai multe documente-contor, ca să nu se blocheze când mulți fani scriu deodată

## Pornire locală

```bash
npm install
npm run dev
```

Fișierul `.env` are configurația web Firebase (variabilele `VITE_FIREBASE_*`). Pentru teste fără baza reală:

```bash
VITE_EMULATOR=1 npm run dev
firebase emulators:start --only firestore,auth
```

## Documentație

- `CLAUDE.md`: produsul, regulile de lucru, designul și modelul de date
- `PROGRESS.md`: ce e gata, ce s-a publicat și cum se publică
- `docs/mockups/`: machetele ecranelor

Artiștii, piesele și datele demo sunt inventate.
