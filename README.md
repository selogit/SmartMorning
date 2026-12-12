# SmartMorning

**Aplikacja na Androida do porannej rutyny: budzik, którego nie da się wyłączyć bez wstania z łóżka, a potem plan poranka prowadzony krok po kroku.**

![Testy](https://img.shields.io/badge/testy-259%20zaliczonych-brightgreen)
![CI](https://github.com/selogit/SmartMorning/actions/workflows/ci.yml/badge.svg)
![Expo SDK](https://img.shields.io/badge/Expo%20SDK-58-000020?logo=expo)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript)
![Kotlin](https://img.shields.io/badge/modu%C5%82%20natywny-Kotlin-7F52FF?logo=kotlin)
![Platforma](https://img.shields.io/badge/platforma-Android-3DDC84?logo=android)

## Najważniejsze

| | |
| --- | --- |
| 🔔 **Natywny moduł w Kotlinie** | [`modules/alarm-channel`](modules/alarm-channel) to własny moduł Expo, napisany w [`AlarmChannelModule.kt`](modules/alarm-channel/android/src/main/java/expo/modules/alarmchannel/AlarmChannelModule.kt), który odtwarza alarm na kanale audio `USAGE_ALARM`. Dzięki temu dzwoni jak prawdziwy budzik, a nie jak powiadomienie, działa w trybie cichym i nie milknie, dopóki zadania pobudki nie zostaną wykonane. |
| ✅ **259 testów automatycznych** | W [`__tests__/`](__tests__) są testy [jednostkowe](__tests__/unit), [integracyjne](__tests__/integration), [funkcjonalne](__tests__/functional) i [wydajnościowe](__tests__/performance). Uruchamia je `npm test`; całość trwa kilka sekund i nie wymaga emulatora. Przy każdym pushu i pull requeście [GitHub Actions](.github/workflows/ci.yml) uruchamia ESLint, sprawdzenie typów i wszystkie testy. |
| 🧩 **Algorytm układu kafelków** | [`src/routine/grid.ts`](src/routine/grid.ts) układa kafelki 1×1, 2×2 i 4×2 na siatce 4 kolumn, jak ekran Start w Windows 8, i zawsze wypełnia luki. Test sprawdza 50 losowych układów pod kątem nakładania się. |
| 🚆 **Dojazd po Warszawie na żywo** | [`src/transit/`](src/transit) bierze opóźnienia, odwołania i utrudnienia z Otwartych Danych Kolejowych PKP PLK. Autobusy i tramwaje nie mają oficjalnych danych o opóźnieniach, więc aplikacja szacuje je z pozycji GPS pojazdów ZTM. |
| 🍳 **Kuchnia AI** | [`src/kitchen/`](src/kitchen) proponuje śniadanie z tego, co jest w lodówce: listę produktów wpisuje się ręcznie albo robi zdjęcie, a przepisy układa Google Gemini. Przy limicie aplikacja przechodzi na zapasowy model, a bez klucza i bez internetu korzysta z 16 wbudowanych przepisów. |
| 🤖 **Asystent z function calling** | [`src/assistant/`](src/assistant) odpowiada na pytania typu „czy wziąć dziś parasol?”. Gemini dostaje opisy dwóch funkcji aplikacji, `get_weather` i `get_day_plan`, sam decyduje, którą wywołać, a aplikacja wykonuje ją w telefonie i odsyła wynik. Pętla ma limit 4 rund, a błędy funkcji wracają do modelu zamiast przerywać rozmowę. |
| 🔒 **Bez backendu** | Wszystkie dane zostają w telefonie. Klucze API wpisuje użytkownik; są szyfrowane przez `expo-secure-store` w Android Keystore i nigdy nie trafiają do repozytorium. |

## Zrzuty ekranu

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/pulpit.png" width="200" alt="Pulpit"><br><sub>Pulpit: zegar, pogoda z poradą, asystent, alarm, notatki</sub></td>
    <td align="center"><img src="docs/screenshots/plan-dnia.png" width="200" alt="Plan dnia"><br><sub>Plan dnia: plansza kafelków, numery = kolejność kroków</sub></td>
    <td align="center"><img src="docs/screenshots/edycja-ukladu.png" width="200" alt="Edycja układu"><br><sub>Edycja układu: przeciąganie, rozmiar, kolejność</sub></td>
    <td align="center"><img src="docs/screenshots/przebieg-planu-dojazd.png" width="200" alt="Przebieg planu: krok Dojazd"><br><sub>Przebieg planu: krok Dojazd z danymi na żywo</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/asystent.png" width="200" alt="Asystent"><br><sub>Asystent: Gemini sam sprawdził pogodę</sub></td>
    <td align="center"><img src="docs/screenshots/pobudka.png" width="200" alt="Ekran pobudki"><br><sub>Ekran pobudki na zablokowanym telefonie</sub></td>
    <td align="center"><img src="docs/screenshots/zadanie-matematyka.png" width="200" alt="Zadanie matematyczne"><br><sub>Zadanie przed wyłączeniem alarmu</sub></td>
    <td align="center"><img src="docs/screenshots/kuchnia-krok.png" width="200" alt="Kuchnia AI w planie dnia"><br><sub>Kuchnia AI: śniadanie z tego, co jest w lodówce</sub></td>
  </tr>
</table>

## Funkcje

- **Budzik** z alarmami codziennymi, jednorazowymi lub na wybrane dni oraz pełnoekranowym ekranem pobudki na zablokowanym telefonie.
- **Zadania przed wyłączeniem alarmu**: matematyka na 5 poziomach trudności, przepisanie frazy, potrząsanie telefonem, przejście określonej liczby kroków albo zeskanowanie własnego kodu QR, np. przyklejonego w łazience. Zob. [`src/challenges/`](src/challenges).
- **Plany poranka**: kilka planów przypisanych do dni tygodnia, układanych z przeciąganych kafelków. Każdy krok może mieć minutnik, który działa także w innej aplikacji, a godziny kroków wyliczają się automatycznie.
- **Kafelki**: wbudowane moduły, takie jak pogoda, notatki, wiadomości, muzyka, dojazd, checklista i Kuchnia AI, oraz skróty do ponad 15 aplikacji, np. Gmaila, Slacka, Teams, Spotify czy Duolingo, albo do dowolnego linku.
- **Pogoda** z Open-Meteo: poranek od 5:00 do 11:00, a po 11:00 już jutrzejszy, z poradami typu „weź parasol” albo „mróz”.
- **Notatki** w Markdownie z paskiem narzędzi, automatyczną kontynuacją list i odhaczanymi zadaniami. Jedno dotknięcie otwiera notatkę „Plan na dziś”.
- **Wiadomości** z Google News RSS, przetwarzane własnym parserem bez zależności.
- **Checklista „Przed wyjściem”**, która zeruje się codziennie i dopisuje rzeczy zależne od pogody.
- **Przypomnienia o śnie** na podstawie pierwszego alarmu w każdym z najbliższych 7 dni.
- **Kuchnia AI**: Gemini proponuje śniadanie z tego, co jest w lodówce, z uwzględnieniem diety, produktów do unikania i czasu przygotowania. Produkty można rozpoznać ze zdjęcia lodówki. Wynik jest zapamiętywany na cały dzień, żeby nie zużywać limitu, a w planie dnia krok od razu pokazuje propozycje.
- **Asystent poranka**: pytanie o pogodę albo plan dnia, na które Gemini odpowiada na podstawie prawdziwych danych z aplikacji, pobranych przez function calling. Pod odpowiedzią widać, z których funkcji skorzystał.
- **Klucze API w jednym miejscu**: Gemini, PKP PLK, ZTM i Open-Meteo w Ustawienia → Klucze API, z przyciskiem „Sprawdź” przy każdym kluczu.
- **Kolor akcentu** zmieniany na żywo, bez restartu aplikacji.

## Technologie

| Obszar | Technologia |
| --- | --- |
| Aplikacja | Expo SDK 58, React Native 0.88, TypeScript w trybie strict, Expo Router |
| Warstwa natywna | Własny moduł Expo w Kotlinie, config pluginy w [`plugins/`](plugins) |
| Powiadomienia | `@notifee/react-native` do alarmów, minutników kroków i przypomnień o śnie |
| Czujniki i kamera | `expo-sensors` do kroków i potrząsania, `expo-camera` do kodu QR i zdjęcia lodówki |
| Przechowywanie | AsyncStorage z migracjami starszych formatów danych; klucze API w `expo-secure-store` |
| AI | Google Gemini API w darmowym planie; w Kuchni odpowiedź musi pasować do schematu JSON, a asystent korzysta z function calling |
| Testy i jakość | Jest 29, ts-jest, ESLint, GitHub Actions |
| Dane | Open-Meteo, Google News RSS, Otwarte Dane Kolejowe PKP PLK, dane.um.warszawa.pl dla ZTM, Google Gemini |

## Struktura projektu

```
src/
  app/          # trasy (Expo Router)
  alarm/        # alarmy, planowanie, ekran pobudki
  challenges/   # zadania pobudki (matematyka, fraza, potrząsanie, kroki, QR)
  routine/      # plany, siatka kafelków, minutniki, checklista
  kitchen/      # Kuchnia AI (Gemini, wbudowane przepisy, zdjęcie lodówki)
  assistant/    # asystent poranka (function calling w Gemini)
  settings/     # ustawienia, klucze API (SecureStore)
  weather/ news/ notes/ music/ transit/ sleep/
modules/alarm-channel/   # natywny moduł w Kotlinie (kanał audio alarmu)
plugins/                 # config pluginy Expo
__tests__/               # testy jednostkowe / integracyjne / funkcjonalne / wydajnościowe
```

## Uruchomienie

```bash
npm install
npx expo run:android      # build deweloperski na telefonie lub emulatorze
```

Aplikacja wymaga **buildu deweloperskiego**. Expo Go nie zadziała, bo projekt używa własnego modułu natywnego i biblioteki notifee.

Build release: `npx expo run:android --variant release`.

Windows: trzymaj projekt w krótkiej ścieżce, np. `C:\Dev\SM`, i włącz `LongPathsEnabled`, bo build C++ przekracza limit 260 znaków ścieżki.

Klucze API do Gemini, PKP PLK, ZTM i Open-Meteo są opcjonalne. Wpisuje się je w aplikacji w **Ustawienia → Klucze API** i są zapisywane tylko w telefonie, zaszyfrowane. Klucz Gemini za darmo: [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

## Testy

```bash
npm test                  # wszystkie 259 testów
npm run test:coverage     # raport pokrycia kodu
npm run lint              # ESLint
npm run typecheck         # sprawdzenie typów
```

| Zestaw | Testy | Zakres |
| --- | --- | --- |
| Jednostkowe | 182 | planowanie alarmów i kolejnych dzwonień, siatka kafelków, edytor Markdown, parser RSS, porady pogodowe, status pociągów i autobusów, pory snu, prompt i odpowiedzi Kuchni AI, wbudowane przepisy, migracja i maskowanie kluczy API, funkcje asystenta |
| Integracyjne | 53 | zapis i migracje formatów, Open-Meteo → porady → checklista, utrudnienia PKP PLK → status pociągu, Kuchnia AI i Gemini: zapasowe modele, limit, zdjęcie, pętla function calling asystenta |
| Funkcjonalne | 14 | trzy scenariusze użytkownika: poranek w dzień roboczy, notatka dnia, „czy zdążę na pociąg?” |
| Wydajnościowe | 10 | pomiary względem czasu jednej klatki, 16 ms; wszystkie z dużym zapasem |

Testy obejmują warstwę logiki, a sieć i magazyn danych zastępują atrapami w pamięci, więc działają w zwykłym Node, bez urządzenia.

## Dane i licencje

Pogoda: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) · Kolej: Otwarte Dane Kolejowe PKP PLK · Komunikacja miejska: otwarte dane m.st. Warszawy (CC BY) · Wiadomości: Google News RSS.

## Licencja

[MIT](LICENSE)
