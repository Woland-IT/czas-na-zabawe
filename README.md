# Czas na zabawę

Progresywna aplikacja webowa (PWA), która zbiera w jednym miejscu wszystkie bazy wydarzeń WolandIT:
koncerty, teatr i operę, wydarzenia w Warszawie i we Wrocławiu, wystawy w muzeach i galeriach,
repertuar kin (Sieradz, Zduńska Wola, Wieluń, Kalisz), premiery filmów i gier oraz spotkania KMF Sagitta.

**Strona:** https://woland-it.github.io/czas-na-zabawe/

## Wersja 2.0 – układ
- Przy pierwszym uruchomieniu wybór miasta (zapamiętany; zmiana w nagłówku).
- Ekran główny z krótkimi sekcjami: Dziś, Ten weekend, Trwa teraz, Koncerty, Teatr, Kino, Dla dzieci, Za darmo, Spotkania, Festiwale, premiery filmów, seriali i gier (ogólnopolskie). Każda ma „Zobacz wszystkie” z pełną listą i stronicowaniem.
- Filtry w arkuszu od dołu: zakres dat, kategoria, dzielnica, za darmo, dla dzieci, źródła danych.
- Szczegóły pod linkiem `#e/<id>`: dodaj do kalendarza (.ics), udostępnij, mapa, bilet lub źródło. Ulubione zapisywane w przeglądarce.
- Grafiki kart to generowane SVG (gradient i ikona kategorii) – bazy nie mają zdjęć.

## Jak to działa
- Czysty HTML + CSS + JavaScript, bez frameworków i bez kroku budowania.
- Przy starcie aplikacja pobiera aktualne pliki JSON prosto z `raw.githubusercontent.com` (zapasowo z GitHub Pages danego repozytorium).
  Bazy same odświeżają się w swoich repozytoriach, więc ta aplikacja nie potrzebuje GitHub Actions.
- Każde źródło ma adapter (`SOURCES` w `app.js`), który sprowadza dane do wspólnego modelu
  (tytuł, data i godzina, data końca, miejsce, miasto, dzielnica, kategoria, tagi, za darmo, dla dzieci, link, źródło).
- Duplikaty między bazami (np. koncert w bazie Warszawy i w bazie koncertów) są pomijane.
- Service worker (`sw.js`): powłoka aplikacji z pamięci podręcznej, dane „najpierw sieć”, a bez sieci ostatnia zapisana kopia.

| Baza | Plik |
|---|---|
| wydarzenia-warszawa | `data/events.json` |
| wydarzenia-wroclaw | `data/events.json` |
| repertuar-kin | `data/screenings.json` |
| koncerty-polska | `data/concerts.json` |
| teatry-polska | `data/shows.json` |
| wystawy-polska | `data/exhibitions.json` |
| galerie-polska | `data/exhibitions.json` |
| premiery-filmow | `data/premieres.json` |
| premiery-gier | `data/games.json` |
| kmfsagitta-app-data | `KMF-spotkania.json` |

Ikony PNG generuje `scripts/make_icons.py` (Pillow). Workflow `.github/workflows/icons.yml` uruchamia go w GitHub Actions i zapisuje pliki w `icons/` (jednorazowo, przy zmianie skryptu).
