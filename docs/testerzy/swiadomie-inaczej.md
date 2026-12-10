# Świadomie inaczej — Smart Kalkulator

Do czego służy ten plik: spis decyzji projektowych właściciela (Mateusza) oraz znanych,
odłożonych braków z `TODO.md` i `AGENTS.md`. Testerzy AI NIE zgłaszają tych pozycji jako
nowych błędów — szkoda powtarzać to, o czym już wiadomo.

## Interfejs i zasady UI

- `maximum-scale=1.0` w `<meta name="viewport">` jest celowe (zasada w `AGENTS.md`) — nie zgłaszać jako błędu dostępności.
- Brak emoji w całym interfejsie — wszystkie ikony są rysowane SVG (celowo, `AGENTS.md`).
- Na dotyku nie ma stanów `:hover` (wszystkie `:hover` są świadomie zamknięte w `@media (hover: hover)`).
- Dolny pasek nawigacji (`Licz`, `Notatki`, `Narzędzia`) występuje tylko na wąskich ekranach `< 640 px`; na szerszych ekranach (iPad, desktop, telefon poziomo 844 px) są górne zakładki i przycisk Notatnika w nagłówku — to celowy układ.
- Brak osobnego przycisku `✕` (Zamknij) w Notatniku na wąskim ekranie telefonu `< 640 px` — tam Notatnik jest ekranem w dolnej nawigacji i wychodzi się przyciskiem `Licz` albo `Narzędzia` (v1.04.51).
- Klawiatura `Wzory` — brak powtórek między kartami (`x`, `π`, `()`, `□/□` celowo są tylko na `+ − × ÷`, nie na `lim ∫`), a wariant `=` wstawia się gestem **przytrzymaj i przesuń na dymek**; samo przytrzymanie i puszczenie w miejscu na `=` celowo otwiera Kroki (decyzje z 2026-11-29 / 2026-12-02).
- Dymki zerknięcia (`data-hint-tap`: `Rozpisz ›`, `≈`, wyniki w marginesie Notatnika) oraz potwierdzenie usunięcia po swipe (5 s) znikają automatycznie po kilku sekundach — nie mylić auto-ukrycia między `tap` a opóźnionym `look` z brakiem działania.

## Ograniczenia emulacji (do weryfikacji na prawdziwym iPhonie)

- Prawdziwa klawiatura systemowa iOS / SwiftKey, natywny schowek iOS, gesty wielopalcowe (pinch-zoom), wibracje (haptics) oraz tryb PWA „Dodaj do ekranu początkowego” nie są wiernie odtwarzane w headless Playwright. Nie zgłaszać braku wysuwania się systemowej klawiatury w emulacji.
- Skaner aparatu (kamera na żywo, latarka, odczyt prawdziwych zdjęć z kartki) nie działa w headless przeglądarce bez fizycznej kamery — nie zgłaszać braku strumienia z kamery.

## Funkcje świadomie wyłączone lub odłożone (z `TODO.md`)

- **Loty na żywo** (`lot BA117`): wymagają płatnego klucza API — świadomie brak.
- **Tekstowe komendy Raycast** (np. `first 10 characters of ...`): poza zakresem aplikacji.
- **`ile miesięcy do 25.12`**: świadomie milczy — miesiąc nie jest stałą jednostką czasu (w przeciwieństwie do dni/tygodni/godzin).
- **Czas roboczy bez świąt PL**: kalkulator liczy pn–pt × 8 h bez kalendarza świąt (znane, odłożone w `TODO.md`).
- **Algebra wymiarowa w Notatniku**: w Notatniku celowo obowiązuje tryb „pierwsza jednostka wygrywa” (ułatwia zapisy typu `Nocleg: 115 pln * 10 os`).
- **Braki znane i już zapisane w `TODO.md` (nie zgłaszać jako „odkryty bug”, można co najwyżej krótko zaznaczyć jako QoL tylko jeśli mocno przeszkadzało w zadaniu):**
  - rata kredytu, procent składany, brutto→netto UoP, odsetki za okres,
  - odchylenie standardowe,
  - `1e3`, `5!`, kropka jako separator tysięcy `1.000,5`,
  - długi wzór na rysunku obok pola zmniejsza się przy bardzo długich całkach/granicach,
  - granice: `lim n→∞ (2/n)^n`, `∛` z liczby ujemnej w granicach, cele `π` i `1/2` w zapisie granicy, drobiazgi kosmetyczne zapisu kroków z `TODO.md`.
- **Funkcje online w trybie offline** (pogoda, kursy akcji/krypto, dojazd, nieznane miasta): w trybie offline mają pokazać czytelny komunikat offline (lub użyć cache), a nie działać magicznie bez internetu — brak danych live bez sieci nie jest błędem (błędem byłby crash albo niejasny/pusty ekran bez komunikatu).
