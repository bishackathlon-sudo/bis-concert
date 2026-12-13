# Progres BIS! — stare la 12 dec. 2026, ~19:40 (versiunea finală pentru juriu)

Citește întâi CLAUDE.md (inclusiv „Buget de citiri Firestore”). Acest fișier spune ce există deja, ca să nu refaci nimic.

## Unde e totul
- Codul actual, sursa de adevăr: acest folder (`~/Claude/bis`). Folderul vechi `~/Downloads/bis-src` e depășit.
- Site public: https://bis-concert.web.app (hosting în proiectul Firebase `bis-concert`).
- Baza de date + Auth: proiectul Firebase **`bis-live-2`** (config în `.env`). Proiectul vechi `bis-concert` are limita de citiri consumată azi; e rezervă.
- Admin: bishackathlon@gmail.com (parola o știe echipa; nu o cere și nu o scrie nicăieri).

## Fișiere (React 18 + Vite, Firebase JS SDK 11)
- `src/firebase.js` — init Firestore (long polling + cache local persistent), `useDocData`, `useQueryData`, reconectare gratuită. NU adăuga polling pe telefoane.
- `src/data.js` — THEMES (bis, ilinca, moto), DEMO_CONCERTS, STATUSES, RANKS, helperi email (hash SHA-256).
- `src/places.js` — țări + orașe (RO + diaspora) cu coordonate; `placeKey`.
- `src/origins.js` — contoare în 10 shard-uri: `origins/*` (hartă), `tally/*` (vot); `useShardCounter` (live, doar ecran/panou), `useShardOnce` (o citire, pe telefon), `rebuildCounters`.
- `src/pages/Fan.jsx` — telefonul: intrare (poreclă, țară, oraș, email + verificare bilet), vot, mesaje, card-suvenir, ranguri.
- `src/pages/Screen.jsx` — ecranul mare: înainte / vot / harta / dezvăluire / final; show de lumini peste orice.
- `src/screen/FanMap.jsx` + `fanMapEngine.js` — harta „De unde ești?” (România → glob, arce de zbor, culorile artistului). `?demo=1` = fani simulați local.
- `src/pages/Admin.jsx` — panoul: tab-uri General, Vot, Mesaje, Lumini, Ecran mare, Bilete; simulare 10.000 fani; „Resetează concertul”; în stânga „↺ Resetează demo-ul”.
- `src/resetDemo.js`, `src/souvenir.js` (card 1080×1920 pe canvas), `src/profile.js` (puncte/ranguri), `src/ui.jsx` (Logo, Beams, LightShow sincronizat, Spotlight).
- `src/pages/AdminFlow.jsx` (NOU) — panoul din macheta Dariei: programul serii (NightBar, „Urmează →”), fluxul artistului cu 10 pași + ON AIR (FlowTab), „Înainte de concert” (PrepTab: program, culori, fundal, setlist + bis, Instagram), „Card Story” (StoryTab), „Bilete și poartă” (GateTab: bilete pe toată seara, check-in, Google), `createDemoNight`.
- `src/pages/Report.jsx` (NOU) — raportul de implicare per seară / per artist, 5 grafice, print A4 (`/admin/raport/:nightId` și tab-ul „Raport”).
- `src/moderation.js` (NOU) — filtrul de limbă română (diacritice, cifre în loc de litere, litere repetate, p.u.l.a, linkuri/reclame). Testat pe 38 de exemple.
- `firestore.rules` — reguli complete (fan scrie doar ale lui, +1 pe contoare doar o dată, bilet = un vot, admin restul). `firestore.indexes.json` — index mesaje (status, at).

## Date (Firestore, proiect bis-live-2)
`nights/{id}` (NOU) {name, venue, city, date, instagram, hashtag, lineup[{cid, name, time}], current} — seara; un singur document mic.
`concerts/{id}` {artist, venue, city, date, theme, bisCandidates[], status pre|live|vote|reveal|ended, winner, lightShow{on,color}, showCities, requireTicket}
  + câmpuri noi: night, genre, from, colors[acc, acc2] (au prioritate față de THEMES, vezi `themeOf`), bg{kind aurora|grid|beam|image|video, name, url}, setlist[],
    step (0–10, pasul din flux), screen ('bg' | 'qr' | null = după status), modMode ('manual' | 'auto'), requireCheckin, requireGoogle, weighted, card{gfx, textColor, show{}}, cardImage
sub-colecții: `fans/{uid}` (+ rank), `votes/{uid}` (+ w 1|2, rank), `messages/{id}` (+ status „filtered”, reason), `emails/{uid}` (privat), `tickets/{sha256(email)}` (+ checkedIn, checkedAt),
`origins/{0-9|sim}`, `tally/{0-9|sim}` (+ w{piesă: voturi cu greutate}), `meta/counter`, `meta/sim`, `meta/bg` și `meta/card` (NOI: imagini JPEG comprimate, data URL, < 700 KB). Plus `profiles/{uid}`.

## Gata și testat (12 dec.)
- Flux complet pe un artist: intrare cu bilet → vot → mesaj aprobat pe ecran → lumini sincronizate → hartă → dezvăluire → card-suvenir. Testat cap-coadă de echipă.
- Reintrare cu același bilet de pe alt telefon (păstrează numărul de fan, nu dă vot în plus).
- Simulare 10.000 de fani (78% RO), harta pe culorile artistului.
- Optimizare citiri (vezi CLAUDE.md).

## Gata (12 dec., ~16:30) — seara cu mai mulți artiști, din planurile și machetele Dariei
Construit peste codul de mai sus, fără să înlocuiască nimic: rutele, statusurile, contoarele, simularea, harta și resetarea merg ca înainte.
- Seara: `/s/:nightId` = un singur QR toată seara; telefonul trece singur la artistul curent, cu tema lui; fanul intrat o dată intră automat la următorii (aceleași date + același bilet, păstrate local pe telefon). `/screen/seara/:nightId` = ecranul serii. Panoul: „Creează seara demo (6 artiști)”, apoi „Începe seara → / Urmează →”.
- Cei 10 pași per artist (BIS-plan-concert.docx), în tab-ul „Fluxul artistului”: bara „Urmează”, carduri pe pași, ON AIR mare (ce vede publicul acum), „Ce vede fanul pe telefon”, votul live, mesaje cu filtru + aprobare automată/manuală + „Aprobă tot”, butonul mare „Aprinde telefoanele”, „Secvența de final” (hartă 18 s → bis 14 s → fundal). Pașii scriu doar câmpuri existente (`flowPatch` în data.js).
- Telefonul: piesele se văd doar în citire până la „Start vot”; mesajele se deschid odată cu votul; filtrul oprește vulgaritățile pe loc („filtered”, nu ajung nici la echipă).
- Ecranul mare: fundalul setului cu numele artistului (aurora / neon grid / reflectoare animate, poză încărcată, sau clip video ales local pe laptopul ecranului, păstrat în IndexedDB); în timpul votului: barele + mesajele + QR mic.
- Bilete pe toată seara (importul scrie biletul la toți artiștii serii), check-in la poartă (tab „Bilete și poartă”), comutatoare: doar cu bilet / doar după check-in / email verificat cu Google (regulile compară sha256(emailul din contul Google) cu biletul).
- Cardul de Story: paleta artistului sau grafică specială încărcată, culoarea textului, ce apare pe card (porecla, nr. fan, piesa aleasă de fan, rang, oraș, data, Instagram), previzualizare cu alți fani; Instagram + hashtag pe card și în textul de share.
- Raportul: per seară și per artist, 5 KPI + 5 grafice (participare, voturi / fani pe artiști, de unde vin, social media, ranguri), top orașe, tabel pe artiști, „Printează / Salvează PDF” (A4, o pagină). ~35 de citiri pe artist, doar la deschidere.
- Vot ponderat după rang (decizia Dariei, 12 dec.: pondere mică, maxim x2): Turist și Corist x1, de la Răgușit (1.000 de puncte) x2; regulile refuză orice peste x2. PORNIT implicit la artiștii serii (comutator per artist în „Fluxul artistului”). `tally.c` rămâne numărul de oameni; `tally.w` are greutățile; ecranul și raportul arată procentele ponderate. Regula din CLAUDE.md „Rangul NU dă voturi în plus” e înlocuită de această decizie.

## Testat (12 dec., în emulatorul Firebase, nu pe bis-live-2)
- Reguli: 28/28 cazuri (check-in, Google, vot x1/x2, +5 trișat refuzat, al doilea vot refuzat, mesaje după status / filtered / auto, nights, meta/bg, meta/card, meta/counter).
- Browser (Playwright, 3 ferestre: panou, telefon 390×844, ecran 1600×900): seara demo → artist curent → intrare fan → vot → mesaj curat + mesaj oprit de filtru → fundal pe ecran → dezvăluire → card de Story → artistul următor cu intrare automată; bilete demo + check-in: fără check-in refuzat, cu check-in intră, apoi intră singur la artistul următor; poză de fundal și grafică de card încărcate; harta; raportul A4 în PDF.

## Nu merge / atenție
- Google: trebuie pornit providerul Google în Firebase Authentication (bis-live-2) și adăugat `bis-concert.web.app` la Authorized domains. Până atunci lasă „Email verificat cu Google” oprit (emailul tastat merge ca înainte).
- Regulile noi cer câmpul `w` la vot: publică hosting-ul și regulile ÎMPREUNĂ. Telefoanele cu pagina veche deschisă nu mai pot vota până la reîncărcare.
- Clipul video de fundal nu se urcă online (Spark fără Storage): se alege pe laptopul ecranului (butonul de jos de pe ecran) sau se pune un link direct MP4.
- Bugetul de citiri: fiecare pas scrie o dată în `concerts/{id}` → o citire pe telefon. 6 artiști × ~12 schimbări ≈ 70 de citiri pe telefon pe seară. Pentru demo e ok; la 1.000+ de telefoane reale depășește 50.000/zi. Pasul următor de optimizare: mută `screen`, `step` și `showCities` într-un document citit doar de ecran (ex. `meta/screen`).
- Biletele unei seri se scriu la fiecare artist (6× scrieri la import). Ok pentru sute de bilete; pentru mii, mutăm biletele la nivelul serii.

## Pasul următor (planul din BIS-plan-concert.docx)
Festival cu 10+ artiști pe seară. Decizii deja luate de echipă:
- Un singur QR pe seară; aplicația trece singură la artistul curent, cu tema lui.
- Biletul e valabil toată seara; un vot pe artist.
- Cardul de Story: echipa alege din panou o paletă de culori per artist (fără imagini încărcate).
- Fluxul per artist: intră artistul (artist curent) → QR → vot în timpul setului → mesaje (filtru automat + aprobare) → final set: harta + câți sunt → dezvăluire → lumini pornite → bis → lumini oprite → card cu porecla, piesa votată de fan, grafica/paleta artistului.
- Panoul organizat pe faze.

## Cum se publică (metoda folosită azi)
1. Codul se modifică în această copie; `npx vite build` trebuie să treacă.
2. Se face un patch (diff) față de versiunea publicată, împachetat cu `patch.py`, și se scrie temporar în documentul Firestore `deploy/bundle` din `bis-live-2` (îl poate scrie doar sesiunea de deploy, vezi regula din `firestore.rules`).
3. În Cloud Shell (contul bishackathlon@gmail.com, proiectul `bis-live-2`): `bash ~/d.sh --only hosting`. Scriptul ia bundle-ul, aplică patch-ul în `~/bis`, rulează `npm run build`, publică **Hosting pe `bis-concert`** și șterge documentul.
4. Regulile Firestore se publică pe **`bis-live-2`**: `cd ~/bis && firebase deploy --only firestore:rules --project bis-live-2` (patch.py o face automat când regulile se schimbă).
5. Verificare: textele noi se caută în bundle-ul publicat (https://bis-concert.web.app/admin → fișierul JS din `assets/`).
Backup-uri: Cloud Shell `~/bis-backup-1912.tgz`, Mac `~/Claude/bis-backup-1912.tgz` (înainte de runda finală).

## Note pentru predare
- Cine a lucrat ultimul: Claude (proiectul Dariei), 12 dec., ~16:30 — vezi PROMPT-PENTRU-RADU.md pentru publicare și teste.
- Test local fără să atingi baza reală: `VITE_EMULATOR=1 npm run dev` + `firebase emulators:start --only firestore,auth`.
- Ultimul deploy: 12 dec., ~15:00 — optimizări citiri + index mesaje.

## Publicat (12 dec., ~16:30, din sesiunea lui Radu)
- Versiunea Dariei (seara cu 6 artiști) e online pe https://bis-concert.web.app; regulile și indexurile pe `bis-live-2`.
- Copie de siguranță a versiunii anterioare: Cloud Shell `~/bis-backup-1620.tgz`.
- Votul ponderat rămâne pornit implicit (decizia echipei). Google sign-in NU e pornit: nu folosiți linkul „verifică-l cu Google” până nu se pornește providerul.
- De făcut din panou: „Creează seara demo (6 artiști)”, apoi „Bilete demo + check-in”.
- 12 dec., ~17:00: după pasul 10, „GATA” pune pe ecranul serii pauza cu logo-ul mare BIS!, cine urmează și QR-ul serii (`nights.break = true`); butonul „URMEAZĂ → artist” trece la următorul (break = false). Linkul „Ecranul serii ↗” din ON AIR duce la `/screen/seara/:id`.

## Runda finală (12 dec., ~19:15–19:40) — doar reparații, fără funcții noi
Fluxul în 10 pași, luminile, giveaway-ul și harta au rămas neschimbate (doar etichetele de sub cifrele hărții au primit plural corect).
1. Pagina fanului: emailul e OPȚIONAL când verificarea biletelor (și emailul verificat cu Google) e oprită; fără email nu se scrie `emails/{uid}` și nu apare bifa de marketing. Cu bilet, emailul rămâne obligatoriu.
2. Pagina fanului: textul de intrare și insigna de sus urmează statusul (ÎN CURÂND / LIVE / S-A ÎNCHEIAT; „Intră în concert” înainte de vot, „Concertul s-a încheiat. Intră și ia-ți cardul-suvenir.” la final).
3. Panou, bara din stânga: „Zonă demo” (închisă implicit) cu Refă seara demo / Resetează demo-ul / Refă concertele demo, fiecare cu confirmare care scrie numele acțiunii; „Ieși” e jos, separat.
4. Ecranul mare la final: cifrele 0 nu apar; fără mesaje nu apare nici peretele de mesaje.
5. „Dezvăluie bisul” fără niciun vot: mesaj în panou (fluxul artistului și tab-ul Vot), ecranul nu se schimbă.
6. Raportul: în panou folosește concertul selectat; `/admin/raport` fără id folosește ultima selecție din panou; după 8 s fără date: „Nu am putut genera raportul. Apasă Recalculează.” + buton.
7. Cardul de Story: Instagram/hashtag goale → rândul nu apare (nici în panou, fără „—”).
8. Plural în română pe ecran și în raport (1 fan / 2 fani / 20 de fani, vot, oraș, țară, card), plus giveaway („participant/participanți”).
9. Tab-ul „Echipă” → „Control”; „Simulează 10.000 de fani (demo)” apare și în fluxul artistului, la pasul 2 (codul QR).
Publicat: Hosting pe `bis-concert` (verificat în bundle). Regulile nu s-au schimbat în această rundă; cele de pe `bis-live-2` sunt cele din 18:37 (cu giveaway). O republicare de control a regulilor a dat eroare de la Google („Ruleset is too complex to compile”, apoi 409), deci regulile live NU au fost atinse.

## Machetele Dariei peste cod (12 dec., ~19:00–20:00) — doar interfață
Bază: `bis-export-daria-1945.zip`. Logica (fluxul în 10 pași, luminile, giveaway-ul, harta, datele, regulile) a rămas neschimbată; nimic nou în Firestore, aceleași citiri pe ecran și pe telefoane.
- Harta: `fanMapEngine.js`, o linie: `Math.pow(Math.max(0, 1 - cc), 1.6)`, ca să nu mai poată da NaN la marginea globului. Atenție: în testele locale (5 orașe, 40 s, plus hartă cu 10.000 de fani simulați) înghețarea NU s-a reprodus; reparația e de siguranță.
- Ecranul mare („Zbor prin litere”, scene noi în `src/screen/Zbor.jsx`, texte fixe în obiectul `TXT` din `Screen.jsx`):
  - înainte / live: tunelul cu bannere (VOT · artist · BIS!), lasere, „VREI BIS?”, apoi QR-ul mare cu piesele pe laterale;
  - vot: cursa pe culoare 3D cu „În frunte”, totalul de voturi, mesajele aprobate pe margini, QR mic jos;
  - harta: cerc → glob → deschidere (~2 s) peste harta neschimbată;
  - dezvăluire: negru, 3-2-1, cardul 3D cu bisul;
  - lumini: particule care scriu „RIDICĂ TELEFONUL” (~5 s), apoi culoarea luminilor, sincronizată ca înainte;
  - final: particulele zboară spre cameră, apoi ecranul „Mulțumim, {oraș}!” existent (decizie deschisă: negru complet în loc de ecranul cu cifre).
  - Neschimbate: fundalul setului (screen = 'bg'), pauza dintre artiști, giveaway-ul.
- Panoul: tab-ul „Ecran mare” are ON AIR mare + butoanele Vot · Hartă · Vot live · Dezvăluire · Lumini · Gata (fiecare apelează ce apela deja butonul vechi: pasul 2, comutatorul hărții, statusurile vote / reveal / ended, luminile). Restul panoului: doar CSS (carduri, etichete, tab-uri ca în machete).
- Testat în emulator (nu pe bis-live-2): toți cei 10 pași cu 10.000 de fani simulați, toate stările ecranului, butoanele de scenă, `/sim/seara-1406`; consola fără erori.

### Idei pentru mai târziu (cer logică nouă, nefăcute)
Harta adaptivă după numărul de oameni + câmpurile țară / spectatori; textele ecranului editabile din panou; ordinea programului, setlist cu 2–4 bisuri; editor de card Story, raport cu grafice noi, filtru automat de mesaje extins; fundal încărcat și culori personalizate salvate; telefon de fan simulat în panou; vot ponderat / check-in / Google extinse.

### Publicat (12 dec., ~20:35)
Versiunea Dariei de mai sus e online pe Hosting `bis-concert` (verificat în bundle). O singură corectură adăugată la publicare: în tab-ul „Ecran mare”, butonul „Vot” e blocat cât votul e deschis (altfel aplica pasul 2, care pune statusul înapoi pe „live” și închidea votul). Regulile nu s-au schimbat.

### Publicat (13 dec., ~00:25) — exporturi în raportul artistului
În `/admin/raport` există un rând „Export:” cu patru butoane: „.md pentru AI”, „CSV”, „JSON” și „Emailuri cu acord (CSV)”. Fișierul .md are cifrele, voturile, orașele, rangurile și întrebări gata de pus unui asistent AI, fără emailuri, doar numărul lor. Emailurile cu acord se citesc doar la apăsarea butonului (se exportă în JSON și în CSV-ul separat). Fișiere: `src/reportExport.js` (nou), `src/pages/Report.jsx`, `src/styles.css`. Publicat doar pe Hosting `bis-concert` și verificat în bundle. Regulile au rămas neschimbate.

## Secvența corectată a ecranului mare (12–13 dec.) — doar interfață
Bază: `bis-cod-final.zip`. Fără schimbări de logică, date sau reguli; aceleași citiri. Ecranul alege scena din câmpurile care există deja (status, screen, showCities, lightShow, winner):
1. Artistul curent (pas 1, `screen: 'bg'` înainte de vot): numele 3D extrudat + inel rotativ cu sala, orașul, data și ora (ora din programul serii). Fără mesaje. Dacă artistul are poză/clip de fundal încărcat, acesta rămâne în spate, întunecat.
2. „VREI BIS?” + QR: neschimbat.
3. Votul cu fundal (pas 4, „vot bis deschis · scanează”) a fost scos: în timpul votului rămâne întrecerea.
4. Harta: pătratul QR devine cerc, apoi glob, apoi harta (neschimbată). Când harta se oprește în timpul votului, se strânge într-un cerc și vine întrecerea.
5. Dezvăluirea: neschimbată.
6. Luminile: „RIDICĂ TELEFONUL” apare o singură dată din particule, apoi ecranul pulsează în culoarea luminilor, pe același ceas ca telefoanele (puls / stroboscop).
7. Stingerea luminilor (pas 9): literele se sting una câte una, apoi turnul 3D al bis-ului (pas 8/9, `screen: 'bg'` după dezvăluire) cu piesa aleasă.
8. Fără slide de „trimite cardurile”.
9. Final (`ended`): prismul 3D „MULȚUMIM, / {ORAȘ}! / PENTRU SEARA ASTA / {ARTIST}”, apoi după 14 s ecranul rămâne negru (Gata).
Textele sunt în obiectul `TXT` din `Screen.jsx`. Testat în emulator: toți cei 10 pași (cu 10.000 de fani simulați), fiecare scenă, butoanele de scenă, `/sim/seara-1406`; consola fără erori.
Idee pentru mai târziu (cere un câmp nou): textul de mulțumire ales din panou (oraș / artist / text propriu).

### Publicat (13 dec., ~01:10) — secvența nouă a ecranului mare (Daria)
Verificat înainte de publicare: doar cele 4 fișiere schimbate, build OK, toate scenele randate fără erori. Corectură adăugată: ecranul de final nu mai citește fanii cu card distribuit și `meta/sim` (cifrele nu mai apar pe ecran). Publicat doar Hosting `bis-concert`; regulile neschimbate.

### Publicat (13 dec., ~01:25) — „Simulare locală” vizibilă
Buton „▶ Simulare locală (fără Firebase)” în bara din stânga a panoului (deasupra „Zonă demo”) și la pasul 2 din fluxul artistului, când artistul face parte dintr-o seară. Deschide `/sim/<seară>`: toată seara rulează doar în browser, zero citiri și scrieri. GATA + logo-ul cu „Urmează” apar doar la artiștii dintr-o seară (nu la concertele separate, ex. MOTO ZEN singur) — neschimbat, la cererea lui Radu.

### GitHub (13 dec., ~01:35)
Repository public `bis-concert`, creat din `~/bis` din Cloud Shell cu `bash ~/r.sh` (fără `node_modules`, `dist`, `.firebase`). `.env` e inclus, la cererea echipei: are doar configurația web Firebase, fără parolă.

### Publicat (13 dec., ~08:35) — intrare în panou fără parolă (demo pentru juriu)
Pe ecranul de login din `/admin` e butonul „INTRĂ FĂRĂ PAROLĂ (DEMO)”: cont anonim + semn în browser → panoul real, cu toate butoanele. Regulile (bis-live-2): `isAdmin()` = contul echipei SAU orice cont anonim; emailurile fanilor rămân doar la contul echipei (`isOwner()`), deci exportul de emailuri și ștergerea lor la resetare nu merg din demo. Atenție: cât timp e pornit, orice cont anonim (și telefoanele fanilor) are drepturi de panou. Pentru închidere: în `firestore.rules`, `isAdmin()` = doar `isOwner()`, apoi publică regulile. Testat live: scriere de panou cu cont anonim = OK; citire emailuri cu cont anonim = refuzată.

### Publicat (13 dec., ~08:50) — intrarea fără parolă ÎNCHISĂ
`isAdmin()` = doar `isOwner()` (contul echipei); nicio altă schimbare în reguli. Pe login, butonul e acum „VEZI DEMO-UL (FĂRĂ CONT)” → `/sim/demo` (seara simulată local, zero scrieri în Firebase). Verificat live: un cont anonim nu mai poate scrie în `nights/` sau `concerts/`; un fan anonim poate intra (test pe `arene-2106`, fan „test-reguli”); mesajul e refuzat cât concertul nu e la vot, ca înainte. Votul și mesajele nu s-au putut testa live (niciun concert la vot); regulile lor nu s-au schimbat. `profiles/{uid}` conține emailul fanului (când îl lasă), citibil doar de contul echipei.
