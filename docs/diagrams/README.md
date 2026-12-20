# Diagramy

Źródła w PlantUML, gotowe obrazy w `out/` (PNG do LaTeX-a, SVG do powiększania).

| Plik | Co pokazuje |
|---|---|
| `architektura.puml` | kontenery, klienci, przepływ żądań |
| `przypadki-uzycia.puml` | role i funkcje systemu |
| `logowanie-sekwencja.puml` | logowanie, odświeżanie sesji, wykrycie kradzieży refresh tokenu |
| `erd.puml` | pełny model danych: kolumny, klucze główne i obce |
| `erd-przeglad.puml` | tabele i powiązania bez kolumn |

Katalog `praca/` zawiera wersje do pracy dyplomowej: mniejsze diagramy (przypadki użycia według ról, model
danych według obszarów, logowanie i odświeżanie sesji osobno), w których tekst po wstawieniu do pracy ma
co najmniej 10 pt. Wspólny styl jest w `praca/_styl.iuml`; render tak samo, w katalogu `praca/`.

`erd.puml` i `erd-przeglad.puml` są wygenerowane ze schematu bazy po migracjach Flyway – po zmianie
schematu trzeba je odświeżyć.

Render (Docker, bez instalowania Javy i Graphviza), w tym katalogu:

```bash
docker run --rm -e PLANTUML_LIMIT_SIZE=16384 -v "$PWD:/data" -w /data plantuml/plantuml -charset UTF-8 -tpng -o out "*.puml"
docker run --rm -e PLANTUML_LIMIT_SIZE=16384 -v "$PWD:/data" -w /data plantuml/plantuml -charset UTF-8 -tsvg -o out "*.puml"
```
