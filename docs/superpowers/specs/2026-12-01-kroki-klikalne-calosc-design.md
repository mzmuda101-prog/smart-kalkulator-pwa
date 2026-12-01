# Kroki z „Pokaż, jak”: każdy krok klikalny jak w Photomath (2026-12-01)

## Cel i powód
Z 273 grup „Pokaż, jak” tylko 24 miały kolorowy klikalny fragment (`⦃…⦄`/`⦅…⦆`); pozostałe 249 (m.in. `Wyłączamy √n przed nawias`, `Rozkładamy na czynniki`, `Granica wykładnika`) pokazywały zwykłe czarne wyrażenie, którego nie dało się kliknąć. Dodatkowo 12 kroków miało jednocześnie `⟪…⟫` i „Pokaż, jak” na tym samym poziomie.

Cel: wzorzec Photomath w całym kalkulatorze — rozumiesz krok, idziesz dalej; nie rozumiesz, klikasz prosto w zmienione (kolorowe) wyrażenie i rozwijasz, jak powstało; w środku rozwijasz kolejny poziom (`⟪…⟫` albo dymek wzoru).

## Podejścia
1. **Ogólna reguła dla każdego kroku `focus` (wybrane)** — gdy krok ma `focus` bez kolorowego kawałka i bez `⟦…⟧`, całe wyrażenie po `lim` dostaje kolor zmiany (`--pair-a`, fiolet) i jest klikalne; klik „na czuja” działa na całym wyrażeniu każdego kroku `focus` (poza `⟦…⟧` i `⟪…⟫`); 12 kroków z `⟪…⟫` + `focus` przenosi linie `↳` jako podkrok w „Pokaż, jak”. Załatwia 100% przypadków jednym mechanizmem.
2. **Osobne kolorowanie części dla każdego typu kroku** — odrzucone na ten etap: wymaga osobnych reguł parsowania dla rozkładu, wyłączania potęg, wykładników i łatwo pominąć nowy typ kroku.
3. **Hybryda (1 + osobny licznik/mianownik tam, gdzie podkroki dotyczą obu)** — możliwe rozwinięcie w przyszłości, jeśli podejście 1 okaże się zbyt kolorowe.

## Projekt
- **Wykrywanie (`js/step-focus.js`):**
  - Gdy krok `head` z `focus` ma jednocześnie top-level `⟪…⟫` z liniami `↳n`, linie `↳` trafiają jako ostatni podkrok (`sub: true`, etykieta `Wyłączamy potęgę z każdego wyrazu`, wzór odziedziczony z `head`), a `head.math` zdejmuje `⟪…⟫`. Zostaje czysta piramida poziomów.
  - Gdy krok `head` z `focus` nie ma `⦃`/`⦅` ani `⟦`, dostaje `focus.whole = true` (czysta metadana — nie zmienia `math`, więc SymPy i LaTeX bez ryzyka regresji).
- **Renderowanie i klik (`app.js`, `styles.css`):**
  - Krok z `focus.whole` dostaje `data-how-pair="a"` (fiolet `--pair-a` na wyrażeniu, przycisku „Pokaż, jak” i osi z kropkami) oraz klasę `has-how-whole` — samo `\lim_{...}` (`.ML__op-limits`) zostaje czarne, reszta wyrażenia fioletowa bez zakreślenia.
  - W każdym kroku `.has-how` kliknięcie w obszar `.steps-ink` poza `[data-formula]` i `[data-detail]` przełącza „Pokaż, jak” (działa także w 23 krokach z liczbą `e`, gdzie niebieski `⟦…⟧` otwiera dymek, a reszta wyrażenia rozwija „Pokaż, jak”).
- **Wyjaśnienie (`js/step-why.js`):** zdanie „dlaczego” dla nowego podkroku `Wyłączamy potęgę z każdego wyrazu`.
- **Bramki (`test/step-focus.js`, `test/e2e/steps-drawing.spec.js`):**
  - 100% kroków `focus` ma `⦃`/`⦅`, `focus.whole` albo `⟦`; 0 kroków `focus` ma jednocześnie `⟪…⟫` na wierzchu.
  - Test e2e: kliknięcie w wyrażenie `Wyłączamy √n przed nawias` rozwija i zwija „Pokaż, jak”; kolor osi zgodny z wyrażeniem; klik w `⟦…⟧` w kroku z liczbą `e` dalej otwiera dymek, a klik poza nim rozwija „Pokaż, jak”.

## Poza zakresem
- Osobne kolorowanie licznika i mianownika w `Rozkładamy na czynniki` (ewentualnie później jako hybryda).
- Grupowanie `focus` w równaniach i analizie (osobny etap).
