# STROMSCHLAG LIVE · 0.3 DEV

Lokale Hörspielpräsentation mit Storyboards und bidirektionaler STROMSCORE-4.0-Steuerung. Der Live Server verbindet Windows, iPad-Remote, Storyboard Player und Cue Editor. Das Protokoll `stromscore.live/1` entspricht dem Partnerstand `74e7db5` auf `develop/stromscore-4.0`. Der Node-Testclient des Partners ist unverändert eingebunden.

[Portables Windows-x64-Testpaket herunterladen](https://github.com/StromschlagProductions/Stromschlag-Live/blob/dev/studio-one-0.3/downloads/STROMSCHLAG-LIVE-0.3-DEV-Windows-x64.zip?raw=true). Das ZIP enthält Node.js und beide Laufzeitbibliotheken. Es benötigt während des Betriebs keine Internetverbindung und keine Entwicklungsumgebung.

1. ZIP vollständig in einen beschreibbaren Ordner entpacken, beispielsweise `Dokumente\StromschlagLive`. Ordner zusammenlassen. Bei einem Update den vorhandenen Ordner `data/` sichern und in die neue Paketkopie übernehmen.
2. STROMSCORE 4.0 DEV auf demselben Windows-Rechner öffnen. In der gewünschten Instanz unter **MIDI / CC → STROMSCHLAG LIVE zulassen** die Freigabe einschalten. **LIVE-Verbindungsdaten …** zeigt ihre Kennung.
3. `Start-Lokal.cmd` doppelklicken. Auf `http://localhost:3000` den Bereich **Musik vorbereiten** öffnen, Liste aktualisieren, die Kennung abgleichen und ausdrücklich zuordnen. Auch eine einzelne Instanz muss ausgewählt werden. Die Auswahl gilt für den laufenden LIVE-Server.
4. Cue Editor öffnen, die Demonstration oder ein eigenes Projekt vorbereiten und **Speichern & ausprobieren** wählen. Dann die Live Remote bedienen. Das Konsolenfenster bleibt geöffnet. Strg+C beendet den Server.

Für eine eigenständige Demonstration kann unter **Musik vorbereiten** die **Simulation ausdrücklich eingeschaltet** werden. Nach Serverstart ist zunächst kein Musikbetrieb zugeordnet. Im realen Betrieb gibt es keinen automatischen Simulatorfallback. Ein Pluginneustart oder erneutes Einschalten der Freigabe erzeugt eine neue Kennung und erfordert eine neue Zuordnung.

Für das iPad Windows und iPad mit dem privaten TP-Link-Reiserouter verbinden. Einen laufenden lokalen Server zuerst beenden, dann `Start-WLAN.cmd` öffnen und die Netzwerkfreigabe bestätigen. Windows-Firewallzugriff für `runtime\node.exe` ausschließlich im privaten Netzwerk erlauben. Bei Bedarf die Client-/AP-Isolation des privaten Routers deaktivieren. Den vollständigen iPad-Link aus der Konsole in Safari öffnen. Er enthält den eigenen LAN-Zugangsschlüssel von LIVE. Dieser unterscheidet sich vom lokalen Plugin-Token. Über Teilen → Zum Home-Bildschirm kann die Remote hinzugefügt werden. Das eigenständige Fenster über lokales HTTP ist von iPadOS abhängig. Safari bleibt verfügbar.

`Start-Lokal.cmd` bindet nur an Loopback, `Start-WLAN.cmd` an lokale Netzwerkschnittstellen. Das WLAN muss vertrauenswürdig sein. Lokales HTTP ist unverschlüsselt, und jeder mit dem LIVE-Schlüssel hat Bedien-/Editorzugriff. Bilddateien sind im freigegebenen Netz lesbar. Keine Router-Portweiterleitung oder öffentliche Internetfreigabe einrichten. Der Plugin-TCP-Endpunkt bleibt ausschließlich auf `127.0.0.1`. Sein Token wird ausschließlich vom lokalen Server gelesen und erscheint weder im Browser noch in Projekten oder Logs.

Die Remote zeigt das quadratische Stimmungsfeld vorrangig. Ein Finger steuert Färbung und Intensität. Zwei Finger verändern die Unruhe bei gehaltener XY-Position. Nach dem Fingerwechsel setzt die Bewegung ohne Positionssprung fort. Unruhe ist zusätzlich direkt regelbar. DICHTE ist ein eigenständiger Parameter. HARMONIE HALTEN, ALTERNATIVE und ZURÜCK verwenden die vorhandenen Pluginfunktionen. Stilnamen und persönliche Feldlisten stammen vom Plugin. Eine Feldwahl schaltet den Stil nicht automatisch auf CUSTOM um. Dafür CUSTOM ausdrücklich im Stilmenü wählen.

Bei CUSTOM stammen alle Punkte, Namen, Positionen und Polygonkanten aus dem Plugin. LIVE berechnet keine eigenen Einflussbereiche. Der ausgefüllte Punkt zeigt die aktuellen Bedienwerte, der kleine dunkle Punkt die zuletzt frisch beobachtete klingende Position. Angefragte und übernommene Spielart werden getrennt angezeigt. Kurze Rollenereignisse blitzen anhand echter Anschlagszähler auf. Fehlende oder seit mehr als 1,5 Sekunden unveränderte Audioaufnahmen werden als unbeobachtet beziehungsweise veraltet gekennzeichnet. Die Rollenanzeige wird dabei gedimmt. LIVE schreibt keine eigene Musikuhr fort.

Lokale Pluginänderungen, MIDI und DAW-Automation aktualisieren die Remote. Empfangene Zustände erzeugen keine Schreibbefehle. Bei Verbindungsverlust werden Musikbedienelemente gesperrt. Die ausdrücklich gewählte Kennung wird neu gesucht und mit neuer Sitzung authentifiziert. Ausstehende Befehle werden verworfen und nicht wiederholt. Ein fehlgeschlagener Feldwechsel verlangt eine erneute bewusste Auswahl aus der aktuellen Bibliotheksrevision. Storyboards und Präsentationssteuerung arbeiten unabhängig weiter.

0.3 ergänzt einen Studio-One-Surface-Prüfadapter für Windows. Er enthält Transport, absolute Cue-Positionen, rückgemeldete Positionen und einen getrennten Score-Fader. Seine tatsächliche Studio-One-8-Verträglichkeit ist noch unbestätigt. Insbesondere die Sekundenabbildung des Cursorparameters muss geprüft werden. Der Prüfbetrieb wird in der Vorbereitung bewusst freigegeben. Standard bleibt die klar bezeichnete simulierte Präsentationsuhr. Es gibt keinen automatischen Rückfall aus dem realen Adaptermodus in eine simulierte Uhr. Der Server hostet weder VSTs noch eine eigene Audioengine. [Einrichtung und erster vollständiger Ablauf](docs/STUDIO-ONE-EINRICHTUNG.md) und [Untersuchung, Belege und Grenzen](docs/STUDIO-ONE-ANBINDUNG.md) beschreiben den konkreten Machbarkeitstest.

Windows für den Publikumsbildschirm auf **Desktop erweitern** stellen. Den Link **Player** aus Startseite oder Editor in einem eigenen Browserfenster öffnen, auf den zweiten Bildschirm ziehen und mit F11 auf Vollbild stellen. Alternativ F oder Doppelklick für Player-Vollbild, Escape zum Verlassen. Der Player enthält keine sichtbaren Bedienfunktionen, erhält das Seitenverhältnis und zeigt fehlende Bilder schwarz. Überblendung 0 erzeugt harte Schnitte. Nächste Bilder werden vorgeladen. Ein iPad-Ausfall beeinflusst den Player nicht.

Im Cue Editor können Präsentationen erstellt, Bilder importiert und Abschnitte sowie Bildfolgen sortiert werden. JPEG, PNG und WebP werden unterstützt. Start- und Endbilder, optionale Bildzeitpunkte, Überblendungen und ausdrücklich aktivierte automatische Übergänge sind bearbeitbar. Bildwechsel und WEITER bleiben getrennte Aktionen. Leertaste entspricht WEITER, Pfeiltasten wechseln Bilder. Textfelder behalten normale Tastaturbedienung.

Feste Abschnitte folgen der gemeinsamen pausierbaren Uhr und warten am Ende auf Freigabe. Freie Erzählungen laufen unbegrenzt. Jeder neue Abschnitt beginnt unabhängig vom zuvor gezeigten Bild mit seinem Startbild. Schwarzblende bleibt bis zur Freigabe aktiv. Editoränderungen werden erst beim erneuten Ausprobieren in die laufende Präsentation übernommen.

Speichern legt Projekte unter `data/projects/` ab. **Portables ZIP exportieren** bündelt das Projekt mit relativen Medienpfaden. **Projekt-ZIP importieren** öffnet eine neue lokale Kopie. Bestehende 0.1-Projekte bleiben mit Formatversion 1 lesbar. Netzwerkzuordnung und Plugin-Token sind kein Bestandteil des Projekts. Uploads sind auf 64 MiB begrenzt, entpackte Projekte auf 256 MiB. Bei parallelem Speichern schützt ein Konflikthinweis vor Überschreiben. Der Serverneustart lädt ein gespeichertes Projekt pausiert bei Abschnitt 1. Die laufende Transportposition wird nicht wiederhergestellt.

Für Entwicklung im Git-Checkout wird Node.js 24 LTS verwendet. HTTP und Dateien nutzen die Standardbibliothek, `ws` übernimmt Browser-WebSockets und `fflate` das ZIP-Format. Die Browserassets und Systemschriften sind vollständig lokal. Der Windows-Paketbau prüft die offizielle Node-Laufzeit gegen deren SHA256-Liste. Lizenztexte liegen im Paket.

```sh
npm ci --cache /tmp/stromschlag-npm-cache
npm start
npm test
npm run test:browser
# Separat gebautes originales Partner-Prüfprogramm und Display vorausgesetzt
STROMSCORE_PROCESSOR=/pfad/ProcessorTests npm run test:processor
npm run package:windows
```

Browserprüfungen benötigen Chromium (`CHROMIUM_PATH`, Standard `/usr/bin/chromium`). Sie verwenden eigene Server, temporäre Daten und Ports 3101/3102/3105/3108. Die Prozessorprüfung verwendet Port 3106. `PORT` und `STROMSCHLAG_DATA` überschreiben Serverport und Datenverzeichnis. `STROMSCORE_LIVE_DIRECTORY` wählt bei Entwicklung ein abweichendes lokales Deskriptorverzeichnis. Unter Windows wird automatisch `%APPDATA%\Stromschlag Audio\STROMSCORE\live` verwendet. Nur bei Bedarf `node src/server.js --lan` zur lokalen WLAN-Freigabe verwenden.

[Gemeinsamer Betrieb mit STROMSCORE](docs/STROMSCORE-BETRIEB.md), [Testbericht](docs/TESTBERICHT.md), [Projektformat](docs/PROJEKTFORMAT.md) und [Masterplan](docs/MASTERPLAN.md) beschreiben Details. Die echte STROMSCORE-Linux-Prozessorprüfung aus Auftrag 02 ist von den DAW-Prüfgegenstellen und der offenen Windows-/Studio-One-/iPad-Hardwareabnahme getrennt. Nach Übergabe von 0.3 DEV gilt Entwicklungsstopp zur gemeinsamen praktischen Abnahme.

Der Studio-One-Prüfadapter benötigt zusätzlich einen separat installierten virtuellen MIDI-Treiber und die mitgelieferte Surface unter `studio-one/`. Er verwendet Windows PowerShell/WinMM. Er wurde mit Prüfgegenstellen getestet. Die eingebettete C#-Brücke wurde unter Mono kompiliert und ihr x64-Strukturlayout geprüft. Windows-MIDI-I/O und Studio One wurden hier nicht ausgeführt. Die offiziellen Handbuchdomains waren in dieser Cloud blockiert. Ergänzungen der Netzwerkfreigabe sind als Entwurf gespeichert und benötigen Übernahme in den Umgebungseinstellungen.

Auftrag 04 ergänzt im Quellstand eine automatische, rein lesende Erkennung der Windows-MIDI-Services-Voraussetzungen. Das Ergebnis erscheint unter „Musik vorbereiten“. Die aktuellen Microsoft-API-Releases sind weiterhin Preview. Integrierte Porterzeugung bleibt deshalb bis zu einer regulär verfügbaren und qualifizierten Lösung gesperrt. Der bestehende loopMIDI-Weg bleibt verfügbar. Das Windows-ZIP 0.3 wurde dafür nicht neu gebaut. [Untersuchung, Quellenstand und Laptop-Empfehlung](docs/WINDOWS-MIDI-SERVICES-AUFTRAG-04.md)
