# Masterplan · STROMSCHLAG LIVE

## Ziel und Architekturentscheidung

Ein Erzähler bedient die Veranstaltung mit wenigen Gesten und einzelnen Tastendrücken. Die Remote priorisiert das musikalische Feld und den bewusst getrennten Abschnittswechsel. Das System arbeitet innerhalb eines privaten WLANs ohne Internet. Präsentationen sind austauschbar und enthalten keine fest eingebauten Hörspielinhalte.

Ein einzelner Node-Prozess bietet geringe Installationskosten und eine gemeinsame Zustandsquelle für Windows, iPad und Publikumsbildschirm. Browseroberflächen vermeiden native iPad-Werkzeuge und funktionieren mit lokalen Assets. Die enthaltene Windows-Laufzeit ermöglicht den Start per Doppelklick. Zwei kleine Laufzeitbibliotheken übernehmen WebSocket-Framing und ZIP-Verarbeitung. Die Wartung bleibt bei lesbaren ES-Modulen und Webstandards.

A, Live Server, hält die aktive Projektkopie und die monotone Uhr. B, Remote, sendet benannte Präsentationsaktionen und musikalische Bedienabsichten. C, Player, lädt den Bildzustand unabhängig von B. D, Editor, speichert Projekte unabhängig von der laufenden Sitzung. Alle Live-Clients erhalten vollständige Snapshots. Die Verbindung transportiert keine Audiodaten.

## Basis 0.1 DEV

Zwei Abschnittstypen, optionale Live-Cues, zeitgebundene Bilder, manuelle Navigation, Pause, definierte Start-/Endbilder, explizite automatische Übergänge, Schwarzblende, harte Schnitte und Überblendung. Portable ZIP-Projekte mit versioniertem JSON und relativen Medienpfaden. Touch-Remote mit XY/Z, Dichte, Lautstärke, Simulatoranzeigen und Rollenaktivität. Windows-seitig bedienbarer Editor. Neutrales Demoprojekt mit fünf Abschnitten und sechs eigenen Testbildern.

Der Simulator liefert Beispielregionen dynamisch über den Server. Seine Steuerungsgrenze nimmt Normalwerte entgegen und liefert Beschriftungen, Spielart, Tonart und Rollen zurück. Der reale Adapter ergänzt diese Klasse seit 0.2. Die Zuordnung zu STROMSCORE erfolgt seit 0.2 über den unveränderten Partnerclient für stromscore.live/1. Die Basis 0.1 simulierte Musik und Hörspieltransport. 0.2 ergänzt einen ausdrücklich zugeordneten realen Musikbetrieb. Die Hörspieluhr bleibt simuliert.

## Praktische Abnahme vor weiteren Entwicklungen

Windows 11 x64 starten und Firewallfreigabe im privaten Netzwerk prüfen. iPad im TP-Link-WLAN verbinden. Home-Bildschirm und Safari-Gesten auf realer Hardware prüfen. Zweitbildschirm einschließlich Vollbild, Schwarzblende und Überblendungen beobachten. Den vollständigen Demoablauf mehrfach mit längeren Erzählungen, Pause, Bildrücksprüngen und temporärem WLAN-Ausfall spielen. Eigenes Projekt exportieren, auf zweitem Windows-Rechner importieren und ohne Internet öffnen. Danach konkrete Bedienungsrückmeldungen gemeinsam auswerten.

Diese praktische Abnahme steht aus. Die Browser-Simulation ersetzt sie nicht. Nach Übergabe von 0.2 DEV wird die Entwicklung bis zur gemeinsamen praktischen Abnahme angehalten.

## Geplante Erweiterungen

- Die bidirektionale STROMSCORE-Anbindung und originale Custom-Geometrie sind seit 0.2 DEV implementiert. Die Windows-/Studio-One-/iPad-Hardwareabnahme bleibt offen.
- 0.3 enthält einen Studio-One-Surface-Prüfadapter für Song-Transport, absolute Cue-Positionen und Score-Fader. Seine Pro-8-Verträglichkeit sowie die Sekundenabbildung und Loopreaktion bleiben praktisch zu prüfen. Show-Page-Steuerung ist offen.
- Score-Fader im 0.3-Prüfadapter an einer ausdrücklich zugeordneten Leiste prüfen. Namensbasierte Zuordnung, Rückmeldung und ausschließliches Score-Routing am Zielrechner abnehmen. Dichte und Pegel bleiben getrennt.
- MIDI-Controller und Fußtaster als zusätzliche Eingabewege für dieselben Serveraktionen.
- Optionale intelligente Bildkopplung mit XY-Bewegungen, Mindeststandzeiten, Haltefunktion und bewusstem Überschreiten von Schwellen. Hysterese und explizite Freigaben müssen verhindern, dass kleine musikalische Bewegungen neue Bilder auslösen.
- Musikalische und visuelle Ereignisse koppeln. Kamerafahrten und langsame Zoombewegungen ergänzen.
- Bühnenhärtung mit Sitzungsschutz, differenzierten Clientrechten, optionalem lokalem TLS, Wiederherstellung, Notfallbedienung und umfassenderer Medienprüfung.

Eine Audioengine, VST-Hosting und eine DAW-Nachbildung gehören nicht zur Architektur dieses Projekts. Das separate STROMSCORE-Repository wird durch diesen Auftrag nicht verändert.

## Stand 0.2 DEV

Der unveränderte Node-Client aus Partnercommit 74e7db5 implementiert den authentifizierten Loopback-Transport stromscore.live/1. Die Vorbereitung führt lokale Deskriptoren auf und verlangt eine ausdrückliche einzelne Zuordnung. Wiederverbindungen lesen den Deskriptor neu, beginnen mit neuer Sitzung und übernehmen einen vollständigen aktuellen Zustand. Ausstehende Befehle werden verworfen.

Die Remote zeigt tatsächliche Parameter, angefragte und übernommene Spielart, Harmonie, Tonart, Transportbeobachtung, Originalpolygone und Rollen aus dem Plugin. Anschlagszähler markieren kurze Ereignisse. Veraltete Hostbeobachtungen werden kenntlich gemacht. DICHTE ersetzt die bisherige Bezeichnung vollständig. Ein Lautstärkeregler ist erst im separaten Studio-One-Paket sinnvoll.

Simulation wird ausdrücklich im Vorbereitungsbereich gewählt. Beim Verlust einer realen Musikverbindung bleiben Musikbedienelemente gesperrt und die Präsentationssteuerung unabhängig verfügbar. Token und Netzwerkzuordnung gehören nicht in Projektdateien.

## Stand 0.3 DEV

Die konkrete Song-Lösung verwendet einen gemeinsamen stillen Erzähl-Loop und definierte Hörspielpositionen. Die hostseitige Regie soll am Clipende auch ohne LIVE-Verbindung in den Loop ausfahren. Feste Bilder folgen empfangenen Positionen, einschließlich Positionssprüngen. Pause in freien Abschnitten stoppt ausschließlich deren lokale Erzählzeit. Der tatsächliche Hoststopp ist eine getrennte Aktion. Die konkrete SDK-Anbindung und Windows-MIDI bleiben ein Machbarkeitstest. Bisherige Bibliotheks-/Präsentationsprojekte bleiben lesbar. Details und Grenzen stehen in STUDIO-ONE-ANBINDUNG.md.

## Auftrag 04 · Windows MIDI Services

Quellenstand 2. Dezember 2026. Die anwendungsgebundene Virtual-Device-Lebensdauer ist bei Microsoft dokumentiert. Die aktuell veröffentlichte neue API wird weiterhin als Preview verteilt. Der Quellstand enthält deshalb eine rein lesende Voraussetzungserkennung, deren Ergebnis im Vorbereitungsbereich erscheint. Automatische Porterzeugung wird noch nicht angeboten. Der bisherige MIDI-Steuerweg bleibt verfügbar. Vor einer Umsetzung sind reguläre API-/OS-Verfügbarkeit sowie WinMM-, SysEx- und Studio-One-Verhalten am Veranstaltungs-Laptop nachzuweisen. Das bestehende 0.3-Paket bleibt unverändert. Details stehen in WINDOWS-MIDI-SERVICES-AUFTRAG-04.md.
