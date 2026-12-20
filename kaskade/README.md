# Kaskade

Ein eigenes Dino-Kartenspiel für Vera. Web-App fürs iPhone (Hochformat), ohne Build-Schritt, ohne Server, ohne Werbung. Alles liegt auf dem Gerät.

- `js/engine.js` Regel-Kern (einzige Regelquelle für Mensch und KI)
- `js/ai.js` vier KI-Stufen: Schlüpfling, Jungdino, Raptor, T-Rex
- `js/progress.js` Spielstand, Sterne, Muscheln, Stufen, Album, Erfolge, Tagesaufgabe, Turm
- `js/art.js` alle Grafiken als SVG aus Code, `js/audio.js` alle Klänge aus Code
- `js/game.js` Spieltisch und Ergebnis, `js/screens/` Menüs

## Starten

    python3 -m http.server 8103   # im Ordner kaskade, dann http://localhost:8103

## Selbstkontrolle

    npm test                      # Regeln, KI-Fairness, simulierte Laufbahn
    node tools/sim.mjs 4 3 200    # KI gegen KI: Stufe 4 gegen Stufe 3, 200 Partien
    node tools/e2e.mjs 3          # spielt 3 Reise-Partien über die echte Oberfläche (Server auf 8103)
    node tools/bot-game.mjs       # Spieltisch-Bot mit Abgleich Anzeige/Regel-Kern (Server auf 8101)
    node tools/meta-test.mjs      # alle Menüs mit drei Spielständen (Server auf 8102)
