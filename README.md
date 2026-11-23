# Ringmaker

Eine App fürs iPhone (und jeden modernen Browser), mit der man Schmuckringe gestaltet,
live in 3D betrachtet, sammelt, stapelt und für den 3D-Druck exportiert.

## Was die App kann

- **Werkbank** – Ring über Regler gestalten, die 3D-Ansicht folgt live und lässt sich mit dem Finger drehen und zoomen. Die Bausteine sind frei kombinierbar:
  - Aufbau: Band, Verlauf, Siegelkopf (oval, Kissen, eckig, Navette), Kuppel, Tafel (schlanker, kantiger Kopf mit flacher Platte; Plattenmaße, Höhe, Eckenradius und Schulterauslauf einstellbar, 8 Abkantungen: scharfkantig, Fase, Rundung, Stufe, Rahmen, Dach, Giebel, Kissen; 10 Plattenmuster plus Gravur)
  - Außenkontur: rund oder Vieleck (3–12 Ecken, mit Eckenrundung)
  - Schiene: Verlauf (gerade, Welle, Zickzack, V-Spitze), Verschluss (geschlossen, offen, Spirale/Bypass; Enden rund, gerade, Kugel, spitz), Kantenform (gerade, Bogenkante, Krone), Drehung des Querschnitts
  - 16 Querschnitte: Halbrund, Bombiert, Linse, Flach, Kissen, Rund, Messerkante, Fase, Pult, Hohlkehle, Randprofil, Stufe, Mittelwulst, Doppelwulst, Randwülste, Dreiwulst
  - 17 Strukturen: Rillen, Kanneluren, Rippen, Schrägrillen, Guilloche, Mäander, Stufenmäander, Stufenband, Perlrand, Gehämmert, Rinde, Punzen, Pyramiden, Schuppen, Kordel, Rändel, Kugeln – wahlweise auf ganzer Fläche, nur mittig oder nur an den Rändern
  - Motive (bis zu zwei, jeweils einzeln, links+rechts gespiegelt, gegenüber, im Drittel, Viertel, Sechstel oder rundum, per Drehregler positionierbar): Formungen am Band (Einschnürung, Einschnürung mit Riffeln, Quer-Riffeln, Verbreiterung, Wulst, Bambusknoten, Ausbuchtung, Verdrillung) und angeformter Zierrat (Schnecke, Doppelschnecke, S-Volute, Triskele, Drahtwicklung, Zopf, Unendlichkeit, Knoten, Kugeln)
  - Glassteine zum Einkleben: 8 Steinformen in handelsüblichen Maßen, drei Schliffe (spitz, flache Rückseite, Cabochon), 14 Farben; Anordnung als Solitär, Trio, Reihe oder rundum; Fassungen eingelassen, Zarge oder Kelch – die Sitze werden mitgedruckt
  - Gravur/Prägung: außen (vertieft oder erhaben), innen, Initialen auf der Siegelplatte
  - 21 Werkstoffe (Gold-, Silber-, Platintöne, Titan, Stahl, Wolfram, Bronze, Messing, Kupfer, Eisen, Keramik, Kunstharz), drei Oberflächen, einstellbare Deckkraft, Zweitmetall (Mittelstreifen, Ränder, längs geteilt, innen, Kopf)
  - Anzeige von Innendurchmesser, US-Größe, Volumen und Gewicht im gewählten Material
- **Galerie** – gespeicherte Ringe mit Vorschaubild; bearbeiten, duplizieren, löschen, exportieren, importieren.
- **Stapel** – mehrere Ringe zusammen auf einem Ringstab oder nebeneinander. V- und Wellenringe schmiegen sich ineinander.
- **Stilbuch** – 42 Ringformen, Techniken, Ornamente, Fassungen und Motive historisch eingeordnet (Herkunft, Grund der Form, Stand, heutige Verwendung), jede als Vorlage zu öffnen.
- **Export** – STL für den 3D-Druck (Millimeter, geschlossener Körper, liegt flach auf dem Druckbett), Ring-Datei (`.ring.json`) zum Weitergeben und Sichern, PNG-Bild.

Alle Daten bleiben auf dem Gerät. Es gibt kein Konto, keinen Server und keine Übertragung.

## Aufs iPhone bringen

Die App ist eine reine Sammlung statischer Dateien – sie muss nur einmal irgendwo per HTTPS erreichbar sein.
Danach läuft sie auch ohne Internet.

1. Die Dateien dieses Ordners hosten, zum Beispiel:
   - **GitHub Pages**: Repository → Settings → Pages → „Deploy from a branch“, Branch auswählen, Ordner `/ (root)`.
     (Bei privaten Repositories braucht Pages einen bezahlten GitHub-Plan; ein öffentliches Repository genügt sonst.
     Die App enthält keine persönlichen Daten – Ringe liegen nur auf dem jeweiligen Gerät.)
   - oder **Netlify Drop** / **Cloudflare Pages**: den Ordner hochladen, fertig.
2. Die Adresse auf dem iPhone in **Safari** öffnen.
3. Teilen-Symbol → **„Zum Home-Bildschirm“**. Ringmaker erscheint als eigenes App-Symbol und startet im Vollbild.

Hinweis: Ringe am besten über das Home-Bildschirm-Symbol nutzen – dort bewahrt iOS die gespeicherten Daten dauerhaft auf.
Zur Sicherheit lässt sich die ganze Sammlung in der Galerie über „Sichern“ als Datei exportieren.

## Lokal ausprobieren

```
npm start        # startet einen Webserver auf http://localhost:8080
npm test         # prüft alle Formen auf geschlossene, druckbare Netze und die STL-Ausgabe
```

Es gibt keinen Build-Schritt und keine Abhängigkeiten außer der mitgelieferten three.js-Bibliothek (`js/vendor`).

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `js/ring.js` | Parametrische Geometrie: aus den Einstellungen wird ein geschlossenes Dreiecksnetz |
| `js/viewer.js` | 3D-Bühne (three.js), Materialien, Stapel-Anordnung, Vorschaubilder |
| `js/text.js` | Gravurtext als Höhenkarte |
| `js/gems.js` | Glassteine für die Darstellung |
| `js/slab.js` | Tafelkopf: Außenradius, Abkantungen, Plattenmuster |
| `js/motifs.js` | Motive: Formungen am Band und angeformter Zierrat |
| `js/catalog.js` | Listen der Formen, Profile, Muster, Materialien |
| `js/handbook.js` | Texte und Vorlagen des Stilbuchs |
| `js/store.js` | Lokales Speichern, Import, Export (STL, Ring-Datei) |
| `js/app.js` | Bedienoberfläche |
| `sw.js` | Offline-Betrieb (bei neuen Versionen `CACHE` hochzählen) |
| `tools/` | Entwicklungswerkzeuge für Bildschirmfotos und Icons (benötigen Playwright) |
