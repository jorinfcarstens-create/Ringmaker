# Ringmaker

Eine App fürs iPhone (und jeden modernen Browser), mit der man Schmuckringe gestaltet,
live in 3D betrachtet, sammelt, stapelt und für den 3D-Druck exportiert.

## Was die App kann

- **Ringe** – alle Entwürfe auf einen Blick. „Neuer Ring“ startet mit einer Vorlage. Gespeichert wird automatisch, Gelöschtes lässt sich zurückholen.
- **Editor** – oben der Ring in 3D (drehen, zoomen, Ansicht wechseln), unten sechs Werkzeuge. Rückgängig und Wiederholen, erneutes Tippen auf ein Werkzeug blendet die Regler aus.
  - Form: Band, Verlauf, kantiges Siegel (Seiten gehen von der breitesten Stelle gerade hoch, wahlweise zulaufend oder als aufgesetzter Block), weiches Siegel, Kuppel; Platte mit 8 Kanten und 11 Mustern; Vieleck, Bogenkante, Krone
  - Band: Größe, Breite, Stärke, 16 Querschnitte, Welle/Zickzack/V, Verdrehung, offen oder Spirale
  - Steine: 8 Formen in handelsüblichen Maßen, frei drehbar, 3 Schliffe, 17 Farben (auch Mondstein mit Schimmer), Solitär/Trio/Reihe/rundum, eingelassen/Zarge/Kelch, auf Wunsch hochgesetzt für Stapelringe
  - Zier: 18 Muster, Ränder (Kordel, Draht, Perldraht), Durchbruch (Ranken, Blattranke, Voluten, Gitter, Kreise, Lochreihe), Motive
  - Gravur außen, innen, auf der Platte
  - Metall: 21 Werkstoffe, Glanz, Schwärzung der Vertiefungen, zweites Metall
- **Stapel** – mehrere Ringe am Finger, einzeln drehbar. Fassungen und Wellen schmiegen sich ineinander.
- **Stilbuch** – 44 Ringformen und Techniken historisch eingeordnet, jede als Vorlage nutzbar.
- **Sichern** – Bild (PNG), STL für den 3D-Druck (Millimeter, geschlossene Körper), Ring-Datei zum Weitergeben, Sicherung der ganzen Sammlung.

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
Zur Sicherheit lässt sich die ganze Sammlung unter „Meine Ringe“ über „⋯“ als Datei sichern.

## Lokal ausprobieren

```
npm start        # startet einen Webserver auf http://localhost:8080
npm test         # prüft alle Formen auf geschlossene, druckbare Netze und die STL-Ausgabe
node test/ui.test.mjs [Breite Höhe]   # Bedienprobe im Browser (braucht Playwright)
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
| `js/trim.js` | Randbordüren: Drähte, Kordel, Perldraht |
| `js/pierce.js` | Durchbruch: Ornamente als Abstandsfeld, `ring.js` schneidet das Netz daran auf |
| `js/templates.js` | Vorlagen für neue Ringe |
| `js/motifs.js` | Motive: Formungen am Band und angeformter Zierrat |
| `js/catalog.js` | Listen der Formen, Profile, Muster, Materialien |
| `js/handbook.js` | Texte und Vorlagen des Stilbuchs |
| `js/store.js` | Lokales Speichern, Import, Export (STL, Ring-Datei) |
| `js/app.js` | Bedienoberfläche |
| `sw.js` | Offline-Betrieb (bei neuen Versionen `CACHE` hochzählen) |
| `tools/` | Entwicklungswerkzeuge für Bildschirmfotos und Icons (benötigen Playwright) |
