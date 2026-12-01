# STROMSCHLAG LIVE · 0.1 DEV

Funktionsfähiger Entwicklungsprototyp für lokale Hörspielpräsentationen mit Storyboards und musikalischer Live-Steuerung. Die musikalischen Werte und der Hörspieltransport sind simuliert. Einsatzplanung für das Burgmuseum im März 2027. Die Anwendung ist für wechselnde Präsentationen ausgelegt.

## Windows in wenigen Schritten

1. [Portables Windows-x64-ZIP herunterladen](https://github.com/StromschlagProductions/Stromschlag-Live/blob/dev/prototype-0.1/downloads/STROMSCHLAG-LIVE-0.1-DEV-Windows-x64.zip?raw=true).
2. ZIP vollständig in einen beschreibbaren Ordner entpacken, beispielsweise `Dokumente\StromschlagLive`. Enthaltene Ordner zusammenlassen. Node.js und beide Laufzeitbibliotheken sind enthalten.
3. `Start-Lokal.cmd` doppelklicken. Die Startseite öffnet sich unter `http://localhost:3000`. Falls der Browser schneller als der Server startet, Seite neu laden.
4. Cue Editor öffnen. Die mitgelieferte Demonstration öffnen oder eine eigene Präsentation anlegen. Mit „Speichern & ausprobieren“ startet Abschnitt 1 in der Remote.
5. Das Konsolenfenster geöffnet lassen. Mit Strg+C den Server beenden. Vorher im Editor speichern.

Windows 11 x64 ist das Zielsystem. Das ZIP wurde unter Linux erstellt und auf Vollständigkeit geprüft. Ein tatsächlicher Windows-Start und ein iPad-Hardwaretest stehen für die praktische Abnahme aus. ARM-Windows ist kein geprüftes Ziel.

## iPad im privaten WLAN

Windows-Rechner und iPad mit dem TP-Link-Reiserouter verbinden. Falls der Router eine Client-/AP-Isolation verwendet, diese für das private Veranstaltungsnetz ausschalten. Internet wird während des Betriebs nicht benötigt.

1. Einen laufenden lokalen Server beenden. `Start-WLAN.cmd` öffnen und die lokale Netzwerkfreigabe mit J bestätigen.
2. In der Windows-Firewall gegebenenfalls den Zugriff für die enthaltene `runtime\node.exe` ausschließlich im privaten Netzwerk erlauben. Das WLAN-Profil muss als privat eingestuft sein. Keine Portweiterleitung, öffentliche Freigabe oder Cloud-Anbindung einrichten.
3. Den vollständigen in der Konsole angezeigten iPad-Link in Safari öffnen. Er enthält IP-Adresse, Port 3000 und Zugangsschlüssel. Den Link vertraulich behandeln. Der Schlüssel wird lokal in `data/access.key` gespeichert. Nach Löschen dieser Datei und Serverneustart sind alte Links ungültig.
4. Safari im Querformat verwenden. Über Teilen → Zum Home-Bildschirm kann die Remote hinzugefügt werden. Die Unterstützung des eigenständigen Fensters über lokales HTTP hängt von iPadOS ab. Safari bleibt der verfügbare Bedienweg. Der Schlüssel wird im jeweiligen Browser gespeichert. Bei fehlendem Zugang erneut den vollständigen Link öffnen.

Der Server bindet mit `Start-Lokal.cmd` nur an Loopback, mit `Start-WLAN.cmd` an alle lokalen Netzwerkschnittstellen. Das private WLAN muss vertrauenswürdig sein. Lokales HTTP ist unverschlüsselt. Jeder mit dem Schlüssel hat Bedien- und Editorzugriff. Bilddateien sind innerhalb des freigegebenen Netzes lesbar. Client-Trennung und TLS sind spätere Bühnenhärtungen.

## Bedienung während der Präsentation

- Ein Finger im Stimmungsfeld steuert Färbung und Intensität. Zwei Finger verändern durch Spreizen/Zusammenziehen die Unruhe bei gehaltener XY-Position. Nach dem Fingerwechsel wird die Bewegung ohne Positionssprung fortgesetzt. Unruhe ist außerdem direkt am Regler einstellbar. Unter „Alternative XY-Bedienung“ stehen zwei weitere Regler bereit.
- PRÄSENZ steuert die simulierte Dichte. LAUTSTÄRKE ist ein eigenständiger simulierter Pegelwert. Spielart, Tonart und neun Rollen werden vom Simulator zurückgemeldet.
- „Bild vor/zurück“ navigiert innerhalb des Abschnitts. WEITER wechselt zum nächsten Programmabschnitt. Im letzten Abschnitt beendet ABSCHLIESSEN die Präsentation.
- Leertaste entspricht WEITER, Pfeiltasten wechseln Bilder. Gedrückthalten löst keine Wiederholung aus. Textfelder behalten ihre normale Tastaturbedienung.
- Pause hält die gemeinsame Uhr an. Fortsetzen setzt sie synchron fort. Ein beendeter Hörspielabschnitt wartet auf WEITER. Nur ausdrücklich aktivierte automatische Übergänge wechseln selbstständig.
- Freie Erzählungen laufen unbegrenzt. Der nächste Abschnitt startet immer mit seinem definierten Startbild. Schwarzblende wirkt unabhängig vom Abschnitt und bleibt bis zur Freigabe aktiv.
- Bei Verbindungsverlust werden Steuerungen gesperrt. Wiederverbindung lädt den aktuellen vollständigen Zustand. Befehle werden während der Unterbrechung verworfen und nachher nicht nachgesendet. Server und Player arbeiten weiter.

## Storyboards auf dem zweiten Bildschirm

HDMI-/Zweitbildschirm unter Windows als erweiterten Desktop konfigurieren. Den Link „Player“ in einem eigenen Browserfenster öffnen, dieses auf den Publikumsbildschirm ziehen und mit F11 den Browser-Vollbildmodus aktivieren. Alternativ F oder Doppelklick für den Player-Vollbildmodus. Escape beziehungsweise F11 beendet Vollbild.

Der Player enthält keine sichtbare Bedienung. Bilder behalten ihr Seitenverhältnis. Nicht belegte Bereiche und fehlende Bilder sind schwarz. Überblendung 0 erzeugt harte Schnitte. Nächste Bilder werden vorgeladen. Das zuletzt geladene Bild bleibt bei einer Player-Netzwerkunterbrechung sichtbar. iPad-Unterbrechungen beeinflussen den Player nicht.

## Cue Editor und portable Projekte

Der Editor unter `/editor` erstellt Projekte, importiert JPEG/PNG/WebP und verwaltet geordnete Abschnitte und Bildfolgen. Für jedes Bild kann eine optionale Uhrzeit in Sekunden eingetragen werden. Start und Ende sind unabhängig auswählbar. Das Startbild gilt bei Position 0, weitere zeitgesteuerte Cues werden beim Überschreiten ihrer Zeit aktiviert. Mehrere Cues zum gleichen Zeitpunkt werden in Bildreihenfolge ausgewertet. Das Endbild eines Hörspielabschnitts gilt bei dessen Ende. Manuelle Bildwechsel bleiben bis zum nächsten überschrittenen Cue erhalten.

Nach „Speichern“ bleibt das Projekt auf diesem Rechner. „Portables ZIP exportieren“ speichert vorher und bündelt Projekt sowie alle verwendeten Medien. „Projekt-ZIP importieren“ erzeugt eine neue lokale Kopie. Fehlende Medien verhindern einen vollständigen Export und werden im Player schwarz dargestellt. Die ZIP-Datei kann auf einen anderen Rechner übertragen und dort importiert werden. Einzelne Uploads und ZIP-Importe sind auf 64 MiB begrenzt, entpackte Projekte auf 256 MiB.

Editoränderungen beeinflussen die laufende Präsentation erst beim erneuten Ausprobieren. Gleichzeitiges Überschreiben durch einen zweiten Editor wird mit einem Konflikthinweis verhindert. Vor dem erneuten Öffnen eigene Änderungen abgleichen. Eine automatische Zusammenführung gibt es in 0.1 DEV noch nicht.

Alle Benutzerdaten befinden sich in `data/`. Diesen Ordner bei Updates sichern. Beim Serverneustart wird ein gespeichertes Projekt pausiert bei Abschnitt 1 geladen. Eine laufende Sitzung wird nicht über einen Serverneustart fortgesetzt.

## Entwicklung und Architektur

Node.js 24 LTS, Standardbibliothek für HTTP/Dateien, `ws` für WebSockets und `fflate` für portable ZIP-Projekte. Kein Frontend-Build und keine externen Laufzeitrequests. Browser verwenden lokale HTML-, CSS- und JavaScript-Dateien mit Systemschriften. Die Windows-Laufzeit wird beim Paketbau von nodejs.org geladen und gegen deren SHA256-Liste geprüft. Abhängigkeiten sind exakt im Lockfile festgelegt. Lizenztexte der Abhängigkeiten und der Node-Laufzeit liegen im Paket.

Die vier Komponenten sind funktional getrennt. `src/server.js` ist die Zustandsquelle, `public/remote.*` die Touch-Remote, `public/player.*` der Publikumsclient und `public/editor.*` der Cue Editor. `src/model.js` verwaltet die monotone Präsentationsuhr, `src/store.js` die Projektablage und `src/simulator.js` die austauschbare Musiksteuerungsgrenze. Ein reales STROMSCORE-Protokoll wird erst gemeinsam mit dessen Entwicklung festgelegt.

```sh
npm ci
npm start
# Optional für das private lokale Netzwerk
node src/server.js --lan
npm test
npm run test:browser
npm run package:windows
```

Für Browserprüfungen wird lokal installiertes Chromium verwendet (`CHROMIUM_PATH` überschreibt den Standardpfad `/usr/bin/chromium`). Tests starten einen eigenen Server und temporäre Daten auf Port 3101. `PORT` und `STROMSCHLAG_DATA` überschreiben Serverport und Datenverzeichnis. Für den ZIP-Bau werden Python 3, Internetzugriff zum offiziellen Node-Download und installierte npm-Abhängigkeiten benötigt. Betrieb des fertigen Pakets benötigt das nicht.

Details stehen in [Masterplan](docs/MASTERPLAN.md), [Projektformat](docs/PROJEKTFORMAT.md) und [Testbericht](docs/TESTBERICHT.md). Nach 0.1 DEV folgt die gemeinsame praktische Abnahme und ein Entwicklungsstopp bis zur Freigabe weiterer Arbeiten.
