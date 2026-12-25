# RouteCast

Radrunden nach Wind und Regen vergleichen. RouteCast nutzt React Native mit Expo, Leaflet und die kostenlose Open-Meteo-API für nichtkommerzielle Nutzung.

## Starten

Node.js ab 22.13 ist erforderlich.

```sh
npm ci
npm run web
```

Für iOS und Android startet `npm start` den Expo-Server. Die App lässt sich mit einer zu Expo SDK 58 passenden Expo-Go-Version öffnen. Die Karte läuft dort in einer WebView.

## Als Web-App auf Android installieren

Öffne die veröffentlichte GitHub-Pages-Seite in Chrome und wähle **⋮ → Installieren und Verknüpfung erstellen → Installieren**. Starte RouteCast anschließend über das App-Symbol für den Vollbildmodus. Wetterdaten und Karte benötigen eine Internetverbindung.

## Routen und Fahrzeiten

Lege GPX-Tracks oder GPX-Routen unter [`routes/`](routes/) ab. RouteCast verwendet den Dateinamen ohne die Endung `.gpx` als Routennamen. Beim Start und Web-Export erzeugt das Projekt aus den Koordinaten Wetter-Messpunkte bei Kilometer 0, 5, 10 usw. und am Ziel.

Der lokale Hintergrunddienst auf diesem Mac stellt den Web-Export unter `http://127.0.0.1:4173/` bereit und startet bei der Anmeldung. Nach Änderungen aktualisiert `npm run build:web` den dort angezeigten Export.

[Fahrzeiten](src/data/fahrzeiten.json) enthält Zeitzone, festes Durchschnittstempo, bevorzugte Abfahrten, Zeitverschiebungen und die Wochenendfenster. RouteCast rechnet mit 30 km/h in der Zeitzone Europe/Berlin. Die bevorzugten Fahrzeiten sind Dienstag und Donnerstag 18 Uhr, Samstag 13 Uhr und Sonntag 10 Uhr. An den anderen Tagen ist 17 Uhr der erste Vorschlag.

Der Abfahrtsregler startet bei der Standardzeit des ausgewählten Tages und lässt sich in 30-Minuten-Schritten einstellen. Eine günstigere Abfahrt wird auf der Skala markiert.

RouteCast bewertet beide Richtungen zum gewählten Startzeitpunkt. Die Wetterdaten stammen von den 5-km-Messpunkten zur geschätzten Ankunftszeit. Zwischen den Messpunkten interpoliert RouteCast den Windvektor und projiziert ihn auf die Fahrtrichtung zwischen je zwei originalen GPX-Punkten. Die Diagramme zeigen die Windkomponente in Fahrtrichtung in km/h über der Streckendistanz. Positive Werte stehen für Gegenwind, negative für Rückenwind. Die kräftigen Flächen zeigen das Abschnittsmittel, die hellen Flächen die Spitzen. Regenkilometer und Regenmenge sind Schätzungen entlang der Strecke. Die Bewertung bevorzugt Gegenwind in der ersten Hälfte, Rückenwind in der zweiten Hälfte und wenig Niederschlag. Zeitvorschläge prüfen ±30 und ±60 Minuten innerhalb der frühesten Abfahrtszeiten. Am Wochenende vergleicht die App die noch verfügbaren Starts am Vormittag und Mittag.

Die Leaflet-Karte färbt den Wind entlang der originalen GPX-Teilabschnitte. Pfeile zeigen alle 2 km die gewählte Fahrtrichtung. Der blaue Rand markiert Niederschlag gemäß den Wetter-Messpunkten.

## Automatische Aktualisierung

Solange RouteCast geöffnet und sichtbar ist, lädt die App zu jeder Viertelstunde die Wetterdaten neu und berechnet die Routenempfehlungen. Beim Wechsel zurück in die App holt sie eine verpasste Aktualisierung sofort nach. Um Mitternacht (Europe/Berlin) wechselt eine abgelaufene Tagesauswahl auf heute und die übliche Abfahrtszeit. Eine für heute oder später geplante Fahrt bleibt mit ihrer Uhrzeit und Routenauswahl erhalten.

## Web-Export und GitHub Pages

`npm run build:web` exportiert die App nach `dist/`. Für eine Website unter einem Unterpfad lässt sich der Export zum Beispiel mit `ROUTECAST_BASE_URL=/RouteCast npm run build:web` erzeugen.

Für GitHub Pages im Repository unter **Settings → Pages → Build and deployment** die Quelle **GitHub Actions** wählen. Der [Workflow](.github/workflows/pages.yml) baut und veröffentlicht Änderungen vom Standard-Branch und übernimmt den Unterpfad aus der Pages-Konfiguration. Der Web-Export nutzt Open-Meteo für die Vorhersage und OpenFreeMap für die Grundkarte. MapLibre und die Leaflet-Erweiterung für die Grundkarte werden von jsDelivr geladen.
