# Praca inżynierska (LaTeX)

Źródła tekstu pracy: `praca.tex` (układ według ogólnouczelnianych zasad UR: Times New Roman 12 pt, interlinia 1,5, wcięcie akapitu 1 cm,
marginesy 2,5 cm i 3,5 cm od strony oprawy, druk dwustronny, numer strony przy zewnętrznym marginesie,
podpisy rysunków i tabel kursywą 10 pt),
`strona-tytulowa.tex` (wzór z Załącznika 1; logo uczelni – plik `logo-ur.png` w tym katalogu, jeśli jest),
`streszczenie.tex` (strona 3: temat po polsku i angielsku, streszczenie), `rozdzialy/*.tex`, `bibliografia.tex`
(kolejność pozycji = kolejność cytowania). Diagramy są brane z `../diagrams/out/`, zrzuty ekranu z `zrzuty/`
(aplikacja webowa: Playwright, aplikacja mobilna: emulator Androida; dane pokazowe z profilu `dev`).

Oświadczenia studenta (Załączniki 5A i 5B do wytycznych) dołącza się tylko do wersji drukowanej, na oficjalnych
formularzach, po stronie tytułowej.

Kompilacja w Dockerze (XeLaTeX; czcionki Times New Roman i Consolas z Windows, bez nich TeX Gyre Termes i DejaVu Sans Mono), z katalogu `docs/praca` w Git Bash:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W)/..:/work" -v "C:/Windows/Fonts:/usr/share/fonts/win:ro" \
  -w /work/praca texlive/texlive:latest bash -c 'fc-cache -f >/dev/null; latexmk -xelatex praca.tex'
```

Wynik: `praca.pdf`. Pliki pomocnicze LaTeX-a są w `.gitignore`.
