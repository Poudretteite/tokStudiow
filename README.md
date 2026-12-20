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
- Aplikacja mobilna: refresh token w Keychain/Keystore (SecureStore), dane do pracy offline tylko w prywatnym katalogu aplikacji, usuwane przy wylogowaniu
- Hasła: BCrypt (koszt 12), zasady wg NIST SP 800-63B, obowiązkowa zmiana hasła startowego, reset przez administratora lub dziekanat
- Limit nieudanych prób logowania na konto i na adres IP (także dla nieistniejących kont)
- Nagłówki bezpieczeństwa: Content-Security-Policy, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS
- Dziennik audytu tylko do dopisywania (blokada `UPDATE`, `DELETE`, `TRUNCATE` w bazie)
- Kontenery bez uprawnień roota, API niedostępne z zewnątrz poza reverse proxy
- Nagłówki izolacji: Cross-Origin-Opener-Policy, Cross-Origin-Embedder-Policy, Cross-Origin-Resource-Policy
- Dokumentacja API (Swagger) tylko w trybie deweloperskim – produkcja nie ujawnia listy adresów
- CI: testy jednostkowe, integracyjne i end-to-end, `npm audit`, budowa obrazów Docker, skan sekretów i skan OWASP ZAP przy każdym pull requeście
- Skan OWASP ZAP (baseline): 65 reguł bez uwag, 0 błędów; 3 informacje wyjaśnione w `.zap/rules.tsv`, raport w `docs/raporty/zap-baseline.html`

## Stack
- Frontend: React 19, TypeScript, Tailwind CSS, TanStack Query, Vite, Vitest
- Aplikacja mobilna: Expo (React Native), TypeScript, TanStack Query, Expo SecureStore
- Backend: Java 21, Spring Boot 4, Spring Security, Gradle
- Baza danych: PostgreSQL 17, migracje Flyway
- Testy: JUnit 5, Testcontainers, JaCoCo, Vitest, Playwright, OWASP ZAP
- Infrastruktura: Docker Compose, nginx, GitHub Actions

## Struktura
```
apps/
├── api/    backend (Spring Boot) + Dockerfile
├── web/    frontend (React) + Dockerfile i konfiguracja nginx
└── mobile/ aplikacja mobilna (Expo, React Native)
packages/
└── shared/ wspólny kod webu i aplikacji mobilnej (TypeScript)
e2e/        testy end-to-end (Playwright)
docs/       diagramy (PlantUML) i raporty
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
   Migracje bazy wykonują się automatycznie. W trybie deweloperskim (`dev`) pusta baza dostaje dane do pokazu –
   uczelnię w 9. tygodniu semestru: 2 wydziały, 5 kierunków (w tym niestacjonarny ze zjazdami w weekendy),
   ok. 90 studentów, 10 prowadzących, 3 semestry (dwa zakończone – indeks z poprawkami i komisją), pełny plan
   tygodnia bez kolizji, ok. 8 tys. wpisów obecności, oceny cząstkowe z poprawkami, gotowe propozycje ocen końcowych,
   ogłoszenia na każdym poziomie i dziennik zdarzeń. Dane są losowane ze stałym ziarnem – zawsze te same.
   Wszystkie konta mają hasło `DEV_ADMIN_PASSWORD` z `.env`:

   | Konto | Rola | Co pokazuje |
   |---|---|---|
   | `DEV_ADMIN_EMAIL` z `.env` | administrator | konta, reset haseł, wydziały, semestry i sale, dziennik zdarzeń, ogłoszenia dla całej uczelni |
   | `dziekanat.wnsit@tokstudiow.pl` | dziekanat WNŚiT | 4 kierunki, grupy, plan, zapisy, import, protokoły; 3 konta bez kierunku, student na urlopie dziekańskim |
   | `dziekanat.wm@tokstudiow.pl` | dziekanat WM | drugi wydział – nie widzi danych WNŚiT |
   | `jan.kowalski@tokstudiow.pl` | prowadzący | 8 grup: dziennik ocen, obecności, propozycje ocen (Systemy operacyjne), dziś zjazd niestacjonarny – „Sprawdź obecność” |
   | `barbara.krawczyk@tokstudiow.pl` | prowadząca | ćwiczenia z kompletem ocen – zatwierdzanie ocen końcowych całej grupy |
   | `marta.zielinska@tokstudiow.pl` | prowadząca | druga grupa laboratoryjna (tydzień B), algebra na matematyce |
   | `adam.lis@tokstudiow.pl` | prowadzący WM | plan w wybrane tygodnie (pielęgniarstwo) |
   | `an123456@tokstudiow.pl` | studentka, 3. sem. | plan całego tygodnia, oceny z poprawką, obecności, indeks z dwóch semestrów, ogłoszenia |
   | `pz123457@tokstudiow.pl` | student | dwa kierunki: zajęcia nakładają się między kierunkami |
   | `nk123464@tokstudiow.pl` | studentka | hasło startowe – najpierw wymuszona zmiana hasła |
   | `hr130101@tokstudiow.pl` | student, 1. sem. | pierwszy semestr, zaliczone szkolenie BHP |
   | `iw150101@tokstudiow.pl` | student niestacjonarny | zjazdy w soboty i niedziele |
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

**Bez internetu** aplikacja działa na danych z ostatniego połączenia: plan całego semestru (każdy tydzień),
oceny, obecności, indeks i ogłoszenia – wszystko, co było już otwarte. Ekran mówi wtedy, z kiedy są dane
(„Brak połączenia – dane zapisane 20.12, 14:05”), a pociągnięcie w dół albo powrót do aplikacji odświeża je,
gdy sieć wróci. Dane leżą w pliku w prywatnym katalogu aplikacji (do 30 dni) i są usuwane przy wylogowaniu,
po wygaśnięciu sesji i przy logowaniu na inne konto; refresh token jest osobno, w SecureStore.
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

### Plik APK (Android)

Budowa w kontenerze z Android SDK – na komputerze nie trzeba instalować Android Studio. Adres API jest wbudowywany
w aplikację z `apps/mobile/.env.local` (`EXPO_PUBLIC_API_URL`), więc ustaw go przed budową. Z katalogu głównego
(Git Bash):

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/src:ro" -v "$(pwd -W)/apps/mobile/dist-apk:/out" \
  -v tokstudiow-gradle:/root/.gradle reactnativecommunity/react-native-android:latest \
  bash /src/apps/mobile/scripts/build-apk.sh
```

Wynik: `apps/mobile/dist-apk/tokstudiow.apk` (poza repozytorium). Pierwsza budowa trwa kilkanaście minut, kolejne
korzystają z pamięci Gradle w wolumenie `tokstudiow-gradle`. Ograniczenia tej wersji:

- APK jest podpisany kluczem debug – nadaje się do instalacji na własnym telefonie, nie do sklepu Google Play;
- tylko procesory `arm64-v8a` (praktycznie wszystkie współczesne telefony);
- ruch HTTP bez szyfrowania jest dozwolony tylko wtedy, gdy adres API zaczyna się od `http://` (sieć lokalna);
  z adresem `https://` aplikacja przyjmuje wyłącznie HTTPS.

Gdy komputer z serwerem dostanie w innej sieci nowy adres, APK nie trzeba budować od nowa: przytrzymanie nazwy
„tokStudiow” na ekranie logowania (albo tytułu „Brak połączenia”) przez 1,5 s otwiera ukryte ustawienie
adresu serwera. Adres jest zapisywany dopiero wtedy, gdy odpowiada pod nim API tokStudiow; „Przywróć domyślny”
wraca do adresu z budowy. Na ekranie braku połączenia aplikacja sama ponawia próbę co 15 s i po powrocie
z tła, więc po odzyskaniu internetu wraca do pracy bez dotykania przycisków.

Pokaz bez sieci uczelnianej – hotspot z telefonu:

1. Na telefonie włącz hotspot i połącz z nim laptopa. Uruchom system z portem otwartym na sieć
   (`WEB_BIND=0.0.0.0` w `.env`, potem `docker compose --profile app up -d`).
2. Odczytaj adres laptopa w sieci hotspotu: `ipconfig` → karta Wi-Fi → „Adres IPv4” (np. `10.39.12.5`).
3. Windows traktuje hotspot jako sieć publiczną, więc zapora blokuje port 8081 – jednorazowo, w PowerShell
   uruchomionym jako administrator:
   `New-NetFirewallRule -DisplayName "tokStudiow 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow -Profile Any`
4. W aplikacji przytrzymaj „tokStudiow” na ekranie logowania i wpisz `http://<adres laptopa>:8081`.

Telefon łączy się wtedy z laptopem bezpośrednio przez własny hotspot, niezależnie od zasięgu internetu.

## Cały system w Dockerze
```bash
docker compose --profile app up -d --build
```
Frontend i API pod http://localhost:8081 (nginx przekazuje `/api` do backendu). Z `SPRING_PROFILES_ACTIVE=dev`
w `.env` powstają konta i dane do pokazu. Na serwerze z prawdziwym adresem przed nginx potrzebny jest HTTPS.
Adres serwera HTTPS wpisz w `TRUSTED_PROXY` w `.env` – inaczej nginx widzi wszystkich użytkowników pod jednym
adresem IP, a limit nieudanych logowań na adres IP obejmuje wtedy wszystkich naraz.

Nagłówki produkcyjne (w tym CSP) można sprawdzić bez Dockera: `npm run build && npm run preview` w `apps/web`.

## Dokumentacja API

W trybie deweloperskim (`dev`) API opisuje się samo (OpenAPI 3): Swagger UI pod
http://localhost:8080/swagger-ui.html, specyfikacja pod `/v3/api-docs`. Logowanie: `POST /api/auth/login`, potem
przycisk **Authorize** z tokenem. Poza trybem `dev` oba adresy są wyłączone. Plik `apps/api/build/openapi.json`
powstaje przy każdym `./gradlew test` (w CI – do pobrania jako artefakt).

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

Pokrycie kodu testami:
- API (JaCoCo): raport po `./gradlew test` w `apps/api/build/reports/jacoco/test/html/index.html`
  (408 testów; linie 97,0%, gałęzie 85,9%; bez danych pokazowych)
- frontend (Vitest + V8): `npm run coverage` – raporty w `packages/shared/coverage` i `apps/web/coverage`
  (wspólna logika 96,5% linii; komponenty webu sprawdzają testy end-to-end)

### Testy end-to-end
Prawdziwa przeglądarka na całym systemie z danymi pokazowymi: logowanie samym loginem, wymuszona zmiana hasła,
uprawnienia ról, indeks i plan studenta, niezapisane oceny w dzienniku, ogłoszenie od prowadzącego do studenta
(sprzątane po teście), wyszukiwarka grup dziekanatu.

```bash
docker compose --profile app up -d --build   # z SPRING_PROFILES_ACTIVE=dev w .env
npx playwright install chromium               # raz
npm run e2e
```
Jeśli Windows blokuje pobraną przeglądarkę (Smart App Control), testy można uruchomić w kontenerze Playwright,
który dzieli sieć z kontenerem `web` (PowerShell, w katalogu głównym):
```powershell
docker run --rm --network container:tokstudiow-web-1 -v "${PWD}:/work" -w /work -e E2E_BASE_URL=http://localhost:8080 --ipc=host mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test -c e2e
```

### Skan bezpieczeństwa (OWASP ZAP)
```powershell
docker run --rm --network container:tokstudiow-web-1 -v "${PWD}/.zap:/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t http://localhost:8080 -c rules.tsv -r zap.html
```

## Diagramy
Architektura, przypadki użycia, sekwencja logowania i model danych (ERD) w PlantUML: `docs/diagrams`,
gotowe obrazy w `docs/diagrams/out`.