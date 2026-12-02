# Skaner: ostrość na słabszych aparatach (2026-12-02)

## Po co
Mateusz zauważył, że na starszych Androidach skaner gorzej łapie ostrość, więc odczyt częściej zawodzi.
Cel: ciągle poprawiać odczyt nieostrych i małych obrazów, a tam, gdzie przeglądarka pozwala, pomóc aparatowi ostrzyć.

## Cele
- Lepszy odczyt rozmytych i małych wycinków na każdym telefonie. Miarą jest `degrade-bench`
  (poziomy blur08/blur15/blur25/down2/down3/phone), bez nowych „cicho złych” na żadnym poziomie realistycznym.
- Na Androidzie: „Zrób” daje prawdziwe zdjęcie z autofokusem i pełną rozdzielczością (`ImageCapture.takePhoto`),
  jeśli przeglądarka je ma; inaczej klatka z podglądu jak dziś.
- Na Androidzie: gdy obraz pod krzyżykiem jest długo rozmyty, aplikacja prosi aparat o ponowne ostrzenie
  (`focusMode`, w miarę możliwości `pointsOfInterest` na krzyżyk), tylko gdy `getCapabilities()` to zgłasza.
- Diagnostyka `?debug=1`: panel pokazuje możliwości aparatu (focusMode, pointsOfInterest, focusDistance, zoom,
  rozdzielczość, takePhoto), żeby Mateusz mógł sprawdzić swoje telefony.

## Poza zakresem (na teraz)
- Zoom i wyższa rozdzielczość podglądu: ryzyko przycięć na starych telefonach, zysk niepewny; wrócić po pomiarach.
- Sterowanie ostrością na iPhonie: Safari jej nie udostępnia. Na iPhonie droga zapasowa to systemowy Aparat
  przez „Wybierz zdjęcie”, i tak już dostępna.
- Nowy model OCR.

## Anty-cele
- Nic nie może pogorszyć dzisiejszych wyników na czystych obrazach ani dodać „cicho złych”.
- Telefony bez tych funkcji działają dokładnie jak dziś: sprawdzamy możliwości, nie zakładamy ich.
- Bez nowych zależności i bez budowania.

## Podejścia
1. **Wybrane: pomiar najpierw, potem sprzęt.** Najpierw obróbka obrazu sprawdzana bench-em (działa wszędzie
   i da się zmierzyć), potem `takePhoto` i ostrzenie na Androidzie za sprawdzeniem możliwości, plus diagnostyka.
2. Najpierw sterowanie ostrością. Odrzucone na początek: nie da się tego sprawdzić bez Androida Mateusza,
   a na wielu modelach te ustawienia nie działają.
3. Systemowy aparat zamiast podglądu na żywo. Odrzucone jako domyślne: wolniejsze i gubi „Łap sam”;
   zostaje jako droga zapasowa przez „Wybierz zdjęcie”.

## Ustalone
- Osobna gałąź `feat/skaner-ostrosc` (worktree `.worktrees/skaner-ostrosc`), bo na main pracują inne czaty.
- Każda zmiana obróbki obrazu przechodzi przez `degrade-bench` przed/po; wynik w opisie commita.
- Kolejność: obróbka obrazu → diagnostyka możliwości → `takePhoto` → ostrzenie.

## Zostawione budującemu
- Jaka obróbka (wyostrzanie, powiększenie małych wycinków, inne), o ile pomiar ją potwierdzi.
- Progi czasu i ostrości dla ponownego ostrzenia.
