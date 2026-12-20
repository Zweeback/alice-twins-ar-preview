# RESISTANCE · Stufe 1 · Nano-Kriege

Spielbar unter `/resistance/` (GitHub Pages: https://zweeback.github.io/alice-twins-ar-preview/resistance/).
Kein Build-Schritt: reine ES-Module, three.js kommt über die Importmap in `index.html`.

## Ablauf

1. **Deck** (Don-Karnage-Luftschiff): Der Junge ist Pilot und Patient zugleich – seine Lunge ist befallen.
   `E` / Tab / Button = harter Cut über die Glyphen-Brücke in die Nano-Ebene.
2. **Lunge** (Nano-Ebene): 5 Wellen aus Glyphen-Pathogenen kommen aus den Eintritts-Röhren.
   - ᚦ **Bazillen** teilen sich, wenn man sie lässt. Wirkstoffe: Penicillin (1), ab Welle 3 Phagen (3, zielsuchend).
   - ᛉ **Viren** jagen den Jungen, docken an und replizieren sich. Wirkstoff: Virostatikum (2).
   - **Fieber-Puls** (Q): Flächenschaden der angeborenen Abwehr, ohne Resistenz, sprengt angedockte Viren ab.
   - Falscher Wirkstoff = `IMMUN`. Infektion 100 % = Kollaps, alle Wellen = „Lunge gesäubert“.
3. **Mutation**: Nach jeder Welle mutiert die lebende Resistenz-Tabelle unter Selektionsdruck
   (`r' = r + druck · anteil · (1 − r) − rückbildung · (1 − anteil) · r`). Wer nur einen Wirkstoff spammt,
   züchtet Resistenz dagegen. Auf dem Deck bildet sich erworbene Resistenz langsam zur Grundresistenz zurück.

Die Tabelle steuert alles: Tempo der KI = `tempo × (0,6 + Resistenz)`, Schaden = `schaden × (1 − Resistenz)`.
Sie wird in `localStorage` gespeichert, ist mit `R` einsehbar und als JSON kopierbar.

## Look

Nach den Referenzbildern (Cel-Shading mit Tusche-Outline, siehe `shaders/cellShade.js`):

- **Deck**: heller 80er/90er-Anime-Tag – blauer Himmel mit gebänderten Cumuli, Wolkenmeer unter dem Horizont,
  weiß-orange Industrie-Luftschiffe, kreisende Doppeldecker, rauchende Schornsteine.
  Der Junge trägt einen orangen Fliegeranzug, hellblauen Helm mit Brille und roten Schal.
- **Nano-Ebene**: biomechanisches Zellschiff im violetten Nebel – pulsierende Voronoi-Zellmembran,
  schwarze Stachel-Panzerung, grüne/türkise Leitbahnen, glühender **Nucleus** und DNA-Helix im Hintergrund.
  Beim Abtauchen zeigt eine kurze Kamerafahrt den Nucleus, bevor die Spielkamera einschwenkt.
- Pathogene bleiben cyan (Bazillen) und rot (Viren), damit sie lesbar sind.
- Membran- und Nebelmuster werden beim Start einmal per GPU in Texturen gebacken
  (pro Frame nur ein Texture-Lookup – schont Handy-GPUs).

## Steuerung

| Desktop | Handy |
| --- | --- |
| WASD / Pfeile laufen, Maus ziehen = Kamera, Rad = Zoom | Joystick links, Wischen = Kamera |
| Leertaste / F halten = feuern (Auto-Ziel) | FEUER halten |
| 1–3 Wirkstoff, Q Fieber-Puls | Wirkstoff-Leiste, PULS |
| E / Tab harter Cut, R Resistenz-Tabelle | Buttons rechts oben |

## URL-Parameter

- `?level=lung` – direkt in der Lunge starten
- `?demo` – Autopilot spielt (Attract-Modus, z. B. für einen Stream); mit `&speed=3` im Zeitraffer (0,25–8)
- `?reset` – lebende Tabelle und Fortschritt verwerfen
- `?seed=7` – reproduzierbare Wellen
- `?vrm=…` – optionaler VRM-Avatar (wie in MVP-0, `alice.vrm` bleibt gesperrt)

## Dateien

- `scene.js` – three.js-Szene (Deck, Lunge, Junge, Pathogen-/Projektil-Ansichten, Eingabe)
- `game/rules.js` – Spielregeln ohne three.js: Tabelle normalisieren, Schaden, Mutation, Rückbildung, `Run`
- `game/bot.js` – Autopilot (für `?demo` und Tests)
- `game/hud.js` – HUD im DOM
- `data/resistance-table.json` – Ausgangstabelle (Stufe-1-Schema; alte mvp-0-Tabellen werden automatisch angehoben)

## Tests

```sh
node --test resistance/test/
```

Debug-Hooks für Headless-Checks: `window.__RESISTANCE_STATS__` (inkl. `game`), `window.__RESISTANCE__`.
