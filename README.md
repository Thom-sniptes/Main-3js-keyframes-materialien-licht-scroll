# CHIPS — Three.js / Oxygen 6

Eigenständige neue Szene auf Basis des exportierten Chips_V6.glb und des vorherigen
TS26R-Keyframe-Editors. Keine Rekonstruktion der C4D-Szene. Die ursprüngliche
GLB-Hierarchie unter Null.1 bleibt unverändert. Der große separate emissive
Cylinder (Studio-Helfer außerhalb der Skulptur) ist ausgeblendet.

## Inhalte
- dist/: fertiger Upload (komplett; /chips/ statt des bisherigen /3js/).
- src/, public/, package.json, vite.config.js, index.html: vollständige Vite-Quellen.
- Oxygen_Einbindung.txt: direkt kopierbare Einbindung, einschließlich Canvas und CSS.
- test.mjs/check-framing.mjs: Prüfungen mit dem tatsächlichen GLB.

## Bewegungen (unabhängig)
1. GLB: ein Clip, 5 gebackene Transform-Spuren, 101 Stützstellen je Spur, 3.333 s.
   Modi in motion.json: scroll (Standard, reversibel 0–100 % Seitenhöhe),
   once (einmal abspielen), pingpong (hin und zurück), off (Startpose).
   Start/Ende 0–1 bezeichnen Clip-Abschnitte, speed nur für Zeitmodi.
2. Globaler Parent: rotation enabled, axis x/y/z, start/end in Grad. Die
   komplette scrollbar verfügbare Dokumenthöhe = 0–100 %. Default 0–360° Y.
3. Kamera: Section-Attribute data-webgl-keyframe, interpolierte Position,
   Blickziel, FOV, Easing, Desktop/Tablet/Mobile. Übernommene GUI mit
   Keyframe-, Übergangs- und Scroll-Vorschau sowie Kopieren/JSON-Export.
   Keyframes setzen nur die Kamera, nicht die GLB-Knoten.
   Das finale Framing kann über die GUI geändert werden.

## Material-JSON (dist/assets/materials.json)
Zuordnung anhand der Original-GLB-Namen:
- rot = Cylinder.2
- weiss = Cylinder.1
- gold = Sphere

Der Export enthält UV0, jedoch keine eingebetteten Texturen. Deshalb arbeitet
die Szene sofort mit einstellbaren Materialfarben und statisch einmalig
vorberechneten Softbox-Spiegelungen (PMREM). Kein Schattenrenderpass und kein
Echtzeit-Raytracing. Die Material-JSON enthält pro Material zwei optional
leere Pfadfelder. Erstelle /chips/textures/ und trage z. B. ein:
```json
{
  "rot": {
    "color": "#ffffff",
    "metalness": 0.08,
    "roughness": 0.23,
    "envMapIntensity": 1.0,
    "aoMapIntensity": 0.85,
    "surfaceColorMap": "../textures/rot-surface.webp",
    "aoMap": "../textures/rot-ao.webp"
  }
}
```
Color Map wird in sRGB geladen, AO linear und beide mit UV0 / glTF-flipY=false.
Bei bereits farbiger Surface Map stelle den Materialfarbton auf Weiß, damit
die Textur nicht zusätzlich getönt wird. AO wird nicht in die Surface Map
eingebacken. Leere Pfade sind die vorgesehene Fallback-Funktion; fehlende Maps
erzeugen eine Warnung und kein Abstürzen. Farb-/Finish-Regler sind in der
Debug-GUI verfügbar; Texturpfade werden aus der JSON gelesen, nicht im GUI
bearbeitet, bleiben beim GUI-Export jedoch erhalten. Bitte AO/Farbmaps passend
zu den GLB-UVs erstellen. Falls eine Map vertikal gespiegelt ist, UVs/Export
prüfen. Die vorhandenen Texturen aus anderen Szenen wurden bewusst nicht benutzt.

## Inbetriebnahme
Vollständigen dist-Inhalt in /chips/ hochladen, relative Ordnerstruktur beibehalten.
Dann /chips/index.html?debug3d=1 als Test öffnen. Für Oxygen siehe Oxygen_Einbindung.txt.
Die GUI speichert nichts automatisch auf dem Server. Exportierte JSON-Dateien
manuell nach /chips/assets/ hochladen. Danach Seite neu laden.
Die alte /3js/-Szene bleibt unberührt.

## Entwicklung
Node 22.12+; npm install; npm run dev; npm run build.
npm test und node check-framing.mjs prüfen Logik und Framing.

## Prüfung und Grenzen
Vite-Build erfolgreich. Der Three.js AnimationMixer wurde mit dem tatsächlichen
GLB getestet: alle Tracks, Start-/Endpose, Rückwärtsscrubbing, unabhängige
Gruppenrotation, responsive Kamera, Materialzuordnung, JSON und UV/Farbraum.
Die Default-Kamera wurde an 101 Scroll-Stellungen mit tatsächlichen Mesh-Vertices
für 1920×1080, 800×1024 und 390×844 geprüft; kein rechnerisches Clipping.
Die visuelle WebGL-Ausgabe im echten Browser/Oxygen sowie die fehlenden Texturmaps
sind noch nicht live validiert. Materialfarben, Licht und Keyframes sind
Startwerte zur Feinjustierung, keine Kopie des C4D-Renders.
