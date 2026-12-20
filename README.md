# tokStudiow

![CI](https://github.com/Poudretteite/tokStudiow/actions/workflows/ci.yml/badge.svg)

Aplikacja webowa odwzorowująca uczelniany system zarządzania tokiem studiów, z naciskiem na bezpieczeństwo. Projekt realizowany w ramach pracy inżynierskiej.

## Funkcjonalności
- Logowanie z tokenami JWT, rotacją refresh tokenów i wykrywaniem ich kradzieży
- Role: student, prowadzący, dziekanat, administrator
- Struktura uczelni: wydziały, kierunki, semestry, sale, przedmioty z formami zajęć
- Przebiegi studiów, hurtowy import studentów (wklejka z Excela lub CSV) z automatycznym adresem uczelnianym
- Grupy zajęciowe i zapisy z kontrolą kolizji w planie
- Plan zajęć: co tydzień, tygodnie A/B albo wybrane tygodnie; kontrola kolizji sal, prowadzących i studentów; odwołane i dodatkowe zajęcia widoczne w planie
- Oceny cząstkowe i końcowe, terminy poprawkowe, termin korekt (koniec sesji + 2 dni), indeks ze średnią
- Obecności na zajęciach
- Ogłoszenia dla grup, kierunków, wydziału i całej uczelni
- Dziennik audytu wszystkich zmian

## Ergonomia – jak najmniej czynności
- „Dzisiejsze zajęcia” prowadzącego: obecność jednym kliknięciem (zajęcia z godzinami i salą z planu tworzą się same, wszyscy domyślnie obecni, klawisze O/N/S/U)
- Oceny całą kolumną: Enter do następnej osoby, „Uzupełnij puste”, wklejenie kolumny z Excela (z numerami albumów – do właściwych osób), import z arkusza
- Oceny końcowe: propozycje już wpisane, zatwierdzenie całej grupy jednym przyciskiem
- Dziekanat: zapisy i przypisanie nowych studentów do kierunku dla wielu osób naraz, zmiana semestru lub statusu zaznaczonym; kilka grup jednym formularzem i równy (alfabetyczny) podział studentów między grupy jednym przyciskiem
- Jedno ogłoszenie do wielu odbiorców naraz (np. do wszystkich swoich grup)
- Pomyłkę w ocenie poprawia się w samej komórce dziennika: kliknięcie, nowa ocena, Enter
- Wyszukiwarka grup (przedmiot, forma, numer, prowadzący; Enter otwiera jedyny wynik)
- Przy układaniu planu lista sal od razu pokazuje, które są wolne w wybranym terminie, a przy zajętych – czym
- Logowanie samym loginem (domena uczelni dopisuje się sama); w aplikacji mobilnej login jest zapamiętany i wystarczy wpisać hasło
- Kliknięcie zajęć w planie otwiera grupę; wybrana zakładka jest w adresie; niezapisane oceny i obecności nie giną przy zmianie zakładki, a przed wyjściem ze strony system pyta

## Bezpieczeństwo
- Autoryzacja na poziomie obiektów: dostęp do cudzych danych zwraca 404 (ochrona przed IDOR)
- Token dostępu tylko w pamięci przeglądarki, refresh token w ciasteczku `HttpOnly`, `Secure`, `SameSite=Strict`
- Hasła: BCrypt (koszt 12), zasady wg NIST SP 800-63B, obowiązkowa zmiana hasła startowego, reset przez administratora lub dziekanat
- Limit nieudanych prób logowania na konto i na adres IP (także dla nieistniejących kont)
- Nagłówki bezpieczeństwa: Content-Security-Policy, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS
- Dziennik audytu tylko do dopisywania (blokada `UPDATE`, `DELETE`, `TRUNCATE` w bazie)
- Kontenery bez uprawnień roota, API niedostępne z zewnątrz poza reverse proxy
- CI: testy jednostkowe i integracyjne, `npm audit`, budowa obrazów Docker i skan sekretów przy każdym pull requeście

## Stack
- Frontend: React 19, TypeScript, Tailwind CSS, TanStack Query, Vite, Vitest
- Aplikacja mobilna: Expo (React Native), TypeScript, TanStack Query, Expo SecureStore
- Backend: Java 21, Spring Boot 4, Spring Security, Gradle
- Baza danych: PostgreSQL 17, migracje Flyway
- Testy: JUnit 5, Testcontainers, Vitest
- Infrastruktura: Docker Compose, nginx, GitHub Actions

## Struktura
```
apps/
├── api/    backend (Spring Boot) + Dockerfile
├── web/    frontend (React) + Dockerfile i konfiguracja nginx
└── mobile/ aplikacja mobilna (Expo, React Native)
packages/
└── shared/ wspólny kod webu i aplikacji mobilnej (TypeScript)
compose.yaml    baza do pracy lokalnej albo cały system (profil app)
```

Część frontendu, która nie zależy od przeglądarki, jest w `packages/shared` (npm workspaces, jeden
`package-lock.json` w katalogu głównym): typy API, klasa błędu i polskie komunikaty po kodach, etykiety, oceny,
plan zajęć z tygodniami A/B, terminy i zasady hasła. Web i aplikacja mobilna importują je jako
`@tokstudiow/shared/...`; komponenty i obsługa sesji są osobno w każdej aplikacji (web: ciasteczko w przeglądarce,
mobile: refresh token w SecureStore).

## Uruchomienie lokalne
Wymagania: Docker Desktop, JDK 21, Node.js 22+.

1. Konfiguracja:
   ```bash
   cp .env.example .env
   ```
   Uzupełnij wartości w `.env` (hasło do bazy, `JWT_SECRET`, konto administratora deweloperskiego).

2. Baza danych:
   ```bash
   docker compose up -d
   ```

3. Backend (http://localhost:8080):
   ```bash
   cd apps/api
   ./gradlew bootRun
   ```
   Migracje bazy wykonują się automatycznie. W trybie deweloperskim (`dev`) pusta baza dostaje dane do pokazu,
   a wszystkie konta mają hasło `DEV_ADMIN_PASSWORD` z `.env`:

   | Konto | Rola | Co pokazuje |
   |---|---|---|
   | `DEV_ADMIN_EMAIL` z `.env` | administrator | konta, reset haseł, wydziały, semestry i sale, dziennik zdarzeń |
   | `dziekanat.wnsit@tokstudiow.pl` | dziekanat WNŚiT | kierunki i przedmioty wydziału, grupy, plan, zapisy, import studentów, protokoły |
   | `dziekanat.wm@tokstudiow.pl` | dziekanat WM | drugi wydział – nie widzi danych WNŚiT |
   | `jan.kowalski@tokstudiow.pl` | prowadzący | dziennik ocen, obecności, oceny końcowe, ogłoszenia |
   | `marta.zielinska@tokstudiow.pl` | prowadząca | druga grupa laboratoryjna (tydzień B) |
   | `adam.lis@tokstudiow.pl` | prowadzący WM | plan w wybrane tygodnie (pielęgniarstwo) |
   | `an123456@tokstudiow.pl` | studentka | plan, oceny z poprawką, obecności, indeks, ogłoszenia |
   | `pz123457@tokstudiow.pl` | student | dwa kierunki: zajęcia nakładają się między kierunkami |
   | `nk123464@tokstudiow.pl` | studentka | hasło startowe – najpierw wymuszona zmiana hasła |
   | `kw200101@tokstudiow.pl` | student WM | plan zmieniający się co tydzień |

   Dane powstają tylko w pustej bazie. Żeby je odtworzyć: `docker compose down -v` i ponowne uruchomienie.

4. Frontend (http://localhost:5173):
   ```bash
   npm install        # w katalogu głównym – instaluje web, aplikację mobilną i wspólny pakiet
   cd apps/web
   npm run dev
   ```

## Aplikacja mobilna

Aplikacja jest tylko dla studentów. Logowanie i dolne zakładki (Expo Router):

- **Plan** – plan zajęć tydzień po tygodniu (A/B), z zajęciami odwołanymi i dodatkowymi,
- **Zajęcia** – przedmioty, a w każdym oceny cząstkowe z wcześniejszymi próbami i obecności,
- **Ogłoszenia** – od prowadzących, dziekanatu i uczelni, dotyczące grup, kierunku i wydziału studenta,
- **Indeks** – zatwierdzone oceny końcowe pogrupowane po semestrach, ze średnią dla każdego kierunku,
- **Konto** – dane konta, zmiana hasła i wylogowanie.

Konto z hasłem startowym najpierw ustawia własne hasło (te same zasady co w przeglądarce); prowadzący, dziekanat i administrator korzystają z webu.
Trasy są w `apps/mobile/src/app` (plik = ekran), logika ocen i obecności – we wspólnym `packages/shared`.

1. Uruchom cały system w Dockerze (niżej) – aplikacja łączy się z API przez nginx na porcie 8081.
2. Uruchom aplikację:
   ```bash
   npm install        # w katalogu głównym, jeśli jeszcze nie
   cd apps/mobile
   npm run android    # emulator Androida (Android Studio); albo npm start i kod QR w Expo Go
   ```
   Serwer Expo działa na porcie 8082 – 8081 zajmuje frontend z Dockera.

Domyślny adres API to `http://10.0.2.2:8081` w emulatorze Androida (tak emulator widzi komputer)
i `http://localhost:8081` w symulatorze iOS. Inny adres, np. backend z `./gradlew bootRun` (port 8080), ustawia
`EXPO_PUBLIC_API_URL` w `apps/mobile/.env.local` (wzór: `.env.example`).

### Aplikacja mobilna na telefonie

Telefon i komputer muszą być w tej samej sieci Wi-Fi. Domyślnie port 8081 słucha tylko na tym komputerze, więc:

1. W `.env` w katalogu głównym ustaw `WEB_BIND=0.0.0.0` i uruchom ponownie: `docker compose --profile app up -d`.
2. Sprawdź adres IP komputera w sieci Wi-Fi (Windows: `ipconfig`, pole „Adres IPv4”), np. `192.168.1.20`.
3. W `apps/mobile/.env.local` wpisz `EXPO_PUBLIC_API_URL=http://192.168.1.20:8081` i uruchom `npm start` w `apps/mobile`.
   Gdy komputer ma kilka kart sieciowych (VirtualBox, WSL), kod QR może wskazywać zły adres – wtedy przed `npm start`
   ustaw adres Wi-Fi: `$env:REACT_NATIVE_PACKAGER_HOSTNAME = "192.168.1.20"` (PowerShell).
4. Na telefonie otwórz w przeglądarce `http://192.168.1.20:8081` – jeśli strona logowania się nie pokazuje, port blokuje
   zapora systemu (Windows przy pierwszym udostępnieniu zwykle pyta o zgodę dla Dockera – wybierz sieć prywatną).
5. Zeskanuj kod QR z terminala aplikacją Expo Go.

Ruch idzie zwykłym HTTP, więc rób to tylko w zaufanej sieci (dom, nie publiczne Wi-Fi) i po pracy wróć do
`WEB_BIND=127.0.0.1`.

Sesja: API bez nagłówka `X-Client: web` oddaje refresh token w treści odpowiedzi. Aplikacja trzyma go w SecureStore
(Keychain / Keystore, tylko na tym urządzeniu), a token dostępu tylko w pamięci. Wylogowanie unieważnia go na serwerze.

## Cały system w Dockerze
```bash
docker compose --profile app up -d --build
```
Frontend i API pod http://localhost:8081 (nginx przekazuje `/api` do backendu). Z `SPRING_PROFILES_ACTIVE=dev`
w `.env` powstają konta i dane do pokazu. Na serwerze z prawdziwym adresem przed nginx potrzebny jest HTTPS.
Adres serwera HTTPS wpisz w `TRUSTED_PROXY` w `.env` – inaczej nginx widzi wszystkich użytkowników pod jednym
adresem IP, a limit nieudanych logowań na adres IP obejmuje wtedy wszystkich naraz.

Nagłówki produkcyjne (w tym CSP) można sprawdzić bez Dockera: `npm run build && npm run preview` w `apps/web`.

## Błędy API

Każdy błąd ma ten sam format (`application/problem+json`, RFC 9457) i stały kod w polu `code`:

```json
{ "title": "Conflict", "status": 409, "detail": "Group is full", "code": "GROUP_FULL" }
```

Klient wybiera komunikat po `code`; `detail` jest tylko dla programisty i może się zmienić. Przy walidacji dochodzi
`fields` (niepoprawne pola), przy imporcie `rows`, przy kolizji w planie `conflicts`. Lista kodów: `ErrorCode.java`,
polskie komunikaty: `packages/shared/src/i18n/errors.ts` (test pilnuje, żeby każdy kod miał tłumaczenie).

## Testy
```bash
cd apps/api
./gradlew unitTest   # same testy jednostkowe, kilka sekund
./gradlew test       # wszystkie, także integracyjne
cd ../..
npm test             # web, aplikacja mobilna i wspólny pakiet
```
Testy integracyjne uruchamiają tymczasową bazę PostgreSQL w kontenerze, więc Docker musi być włączony.