# Kaskade

Ein eigenes Dino-Kartenspiel für Vera. Web-App fürs iPhone (Hochformat), ohne Build-Schritt, ohne Server, ohne Werbung. Alles liegt auf dem Gerät.

- `js/engine.js` Regel-Kern (einzige Regelquelle für Mensch und KI)
- `js/ai.js` vier KI-Stufen: Schlüpfling, Jungdino, Raptor, T-Rex
- `js/progress.js` Spielstand, Sterne, Muscheln, Stufen, Album, Erfolge, Tagesaufgabe, Turm
- `js/art.js` alle Grafiken als SVG aus Code, `js/audio.js` alle Klänge aus Code
- `js/scene.js` die sechs gemalten Landschaften (Himmel, Ferne, Boden) hinter allen Bildschirmen
- `js/game.js` Spieltisch (`layout()` rechnet alle Maße aus Breite und Höhe), `js/screens/` Menüs und Ergebnis
- `css/base.css` Farben, Schrift, Knöpfe, Dialoge; `css/game.css` Spieltisch; `css/screens.css` Menüs
- `fonts/` Fredoka und Nunito (OFL, Lizenz liegt bei)

## Starten

    python3 -m http.server 8103   # im Ordner kaskade, dann http://localhost:8103

## Selbstkontrolle

    npm test                      # Regeln, KI-Fairness, simulierte Laufbahn
    node tools/sim.mjs 4 3 200    # KI gegen KI: Stufe 4 gegen Stufe 3, 200 Partien
    node tools/e2e.mjs 3          # spielt 3 Reise-Partien über die echte Oberfläche (Server auf 8103)
    node tools/bot-game.mjs       # Spieltisch-Bot mit Abgleich Anzeige/Regel-Kern (Server auf 8101)
    node tools/meta-test.mjs      # alle Menüs mit drei Spielständen (Server auf 8102)
    node tools/upgrade-test.mjs <alt> <neu>   # Spielstand samt laufender Partie aus einer alten Fassung laden

Bei jeder Änderung `CACHE` in `sw.js` hochzählen und neue Dateien dort eintragen.
Der Spielstand (`kaskade.save.v1`) muss ältere Fassungen immer laden können.
