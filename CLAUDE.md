# BIS! — context pentru Claude

Hackathon HACKSTAGE, 12–13 decembrie 2026. Echipă de 2. Tot codul se scrie azi, în timpul evenimentului.
Locația se închide la 22:00: până atunci MVP-ul trebuie să meargă cap-coadă și să fie publicat.

## Produsul

BIS! e o aplicație web pentru concerte. Fanul scanează un QR, intră fără cont, votează piesa de bis, trimite mesaje pe ecranul mare și primește un card-suvenir pentru Instagram Story. Artistul are un panou din care conduce seara și primește datele propriilor fani.

Trei ecrane care citesc aceleași date în timp real: telefonul fanului, ecranul mare (proiector 16:9) și panoul artistului.

## Reguli de lucru

- Lucrăm pe pași, în ordinea din „Ordinea de construcție”. Un pas odată. La finalul fiecărui pas te oprești și îmi spui exact ce comenzi rulez și cum testez. Nu treci la pasul următor până nu confirm.
- Nu adăuga funcții pe care nu le-am cerut. Păstrează codul simplu și ușor de citit.
- Fără API-uri AI plătite sau alte servicii externe.
- Proiectul Firebase e pe planul gratuit Spark: fără Cloud Functions și fără Storage. Toată logica rulează în client, protejată de regulile Firestore.
- După fiecare pas care merge: actualizează PROGRESS.md (ce e gata, ce nu merge, pasul următor) și propune un `git commit` cu mesaj clar în română.
- Nu face `firebase deploy` decât când îți cer. Nu modifica nimic direct în consola Firebase.
- Textele din interfață sunt în română, cu diacritice (ș, ț cu virgulă). Ton: scurt, cald, la persoana a II-a („Intră în concert”, „Votul tău a intrat. Ține-te bine.”).
- Utilizatorul nu vede niciodată erori tehnice („permission denied”, coduri). Fiecare stare spune ce se întâmplă și ce poate face fanul acum (vezi docs/mockups/16-stari-speciale.png).

## Stack

- React + Vite, CSS simplu (fără framework de UI).
- Firebase JS SDK: Firestore, Authentication (Anonymous pentru fani, Email/Password pentru admin), Hosting.
- Proiect Firebase existent: ID `bis-concert`, Firestore în `eur3`, pornit în production mode. Auth Anonymous și Email/Password sunt deja activate. Aplicația web „BIS web” e deja înregistrată.
- Configurarea web o iei cu `firebase apps:sdkconfig web --project bis-concert` și o pui în `.env` ca variabile `VITE_FIREBASE_*`. `.env` intră în `.gitignore`.
- QR: `qrcode.react`. Fonturi: `@fontsource/anton` și `@fontsource/inter`.
- Link public: https://bis-concert.web.app

## Design (sursa: docs/mockups/*.png)

Machetele sunt referința vizuală. Când construiești un ecran, deschide macheta lui și reprodu-o cât mai fidel.

Culori:
- Noapte `#0D0A14` (fundal peste tot), Catifea `#1A1424` (carduri), Catifea deschis `#251C33`
- Roșu Bis `#FF3B5C` (acțiuni, butoane, „!” din logo — mereu roșu)
- Reflector `#FFC53D` (rar: câștigătorul, numărul de fan, momentele mari)
- Fum `#9C93AE` (text secundar), Alb Scenă `#F6F2FA` (text principal), Verde aprobat `#3DDC97`
- Butoanele principale: text Noapte pe Roșu Bis (nu alb).

Tipografie: Anton, doar MAJUSCULE, pentru titluri, nume de artist și numere mari. Inter pentru tot restul; cifre cu `font-variant-numeric: tabular-nums`. Ecranul mare: nimic sub 32 px la 1920×1080.

Formă: colțuri 16 px pe telefon, 24 px pe ecranul mare; spațiere din 8 în 8; un singur buton principal pe ecran; iconițe linie 2 px.

Teme per artist (schimbă doar accentele și gradientul de fundal):
- Ilinca Nor (pop): `#FF7AC6`, `#B69CFF`
- MOTO ZEN (urban): `#39E6FF`, `#D7FF3D`

Show de lumini: puls lent, maximum un puls pe secundă, fără efect stroboscopic.

## Rute

| Rută | Ecran | Machetă |
| --- | --- | --- |
| `/c/:concertId` | Telefonul fanului (mobile-first) | 08, 13, 14, 16, 18 |
| `/screen/:concertId` | Ecranul mare 16:9 | 09, 10, 13, 14 |
| `/admin` | Panoul artistului (login email + parolă) | 11, 13 |
| `/admin/raport/:concertId` | Raportul de după concert | 15 |
| `/wrap` | Wrap-ul de final de an | 19 |

## Date (Firestore)

| Colecție | Câmpuri |
| --- | --- |
| `concerts/{concertId}` | artist, city, venue, date, setlist[], bisCandidates[], status (`pre` / `live` / `vote` / `reveal` / `ended`), winner, theme, lightShow {on, color}, sponsor {name, logo} |
| `concerts/{id}/fans/{uid}` | nickname, fanNumber, joinedAt, city, shared, email (opțional), consent, simulated |
| `concerts/{id}/votes/{uid}` | song, at, simulated (id-ul documentului = uid, deci un singur vot) |
| `concerts/{id}/messages/{msgId}` | uid, nickname, rank, text (max 120), status (`pending` / `approved` / `rejected`), at |
| `concerts/{id}/meta/counter` | nextFanNumber (tranzacție la fiecare intrare) |
| `profiles/{uid}` | points, rank, concerts[], votesCount, correctVotes, km, simulated |

Reguli de securitate: fanul scrie doar documentele cu id = uid-ul lui; mesajele se creează doar cu status `pending` și max 120 de caractere; votul se acceptă doar când concertul are status `vote`; restul scrierilor (concert, statusuri, aprobări) doar adminul. Ecranul mare citește doar mesajele `approved`.

## Ranguri (pagina 18)

Puncte: intrare la concert 100, vot 20, vot pe piesa câștigătoare +10, mesaj aprobat 10, card distribuit 30.

| Rang | Puncte | Descriere |
| --- | --- | --- |
| Turist | 0 | Ai venit, ai văzut. |
| Corist | 300 | Știi refrenul. |
| Răgușit | 1000 | Ai dat tot. Vocea, nu. |
| Groupie | 2500 | Paza te salută. |
| Mobilier | 5000 | Faci parte din sală. |

Avantaje: insigna rangului lângă poreclă pe ecranul mare; mesajele rangurilor mari primele în coada de moderare; card-suvenir special de la Răgușit; presale cu 24 h înainte de la Groupie. Rangul NU dă voturi în plus.

## Date pentru demo

- Concert 1: Ilinca Nor, Sala Polivalentă, Cluj-Napoca, 14 iunie 2027. Candidate la bis: Aproape, Lumini de iulie, Nord, Fără semnal.
- Concert 2: MOTO ZEN, Arenele Romane, București, 21 iunie 2027. Candidate la bis: Asfalt, 3 dimineața, Neon, Ultimul tren.
- Artiștii și piesele sunt inventate. Nu folosi nume, poze sau logo-uri de artiști reali.
- Orașe: fișier JSON local cu ~40 de orașe din România (nume + coordonate), distanța în linie dreaptă cu formula haversine.
- Text acord email: „Vreau să aflu primul de presale-urile [artist]. Poți renunța oricând.” Bifa e nebifată implicit.
- Datele simulate au `simulated: true` și se pot șterge din admin cu „Resetează concertul”.

## Ordinea de construcție

MVP (obligatoriu până la 22:00):
1. Schelet: Vite + React, Firebase din `.env`, rutele goale, fonturile și culorile ca variabile CSS, primul deploy de test.
2. Ecranul fanului: intrare cu poreclă + oraș, Anonymous Auth, număr de fan (tranzacție), vot (o singură dată), mesaj (pending), totul live după status. Machetele 08 și 16.
3. Ecranul mare: QR, fani conectați, grafic vot live, mesaje aprobate, dezvăluirea câștigătorului. Machetele 09 și 10.
4. Panoul artistului: login, creare concert, butoane de status, moderare mesaje, statistici, export CSV (doar fanii cu acord). Macheta 11.
5. Card-suvenir (canvas 1080×1920, Descarcă + Distribuie cu Web Share API) și formularul de email. Macheta 12.
6. Reguli Firestore, test cu 3+ telefoane, deploy. → MVP înghețat.

Adăugări, în ordinea priorității, doar după MVP:
7. Modul demo: „Simulează 300 de fani” + „Resetează concertul”.
8. Show de lumini (macheta 13).
9. De unde ați venit (macheta 14).
10. Ranguri și wrap (machetele 18 și 19).
11. Raport și sponsor (macheta 15).
12. Tema a doua aplicată (macheta 17).
