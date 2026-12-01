# Masterplan · STROMSCHLAG LIVE

## Ziel und Architekturentscheidung

Ein Erzähler bedient die Veranstaltung mit wenigen Gesten und einzelnen Tastendrücken. Die Remote priorisiert das musikalische Feld und den bewusst getrennten Abschnittswechsel. Das System arbeitet innerhalb eines privaten WLANs ohne Internet. Präsentationen sind austauschbar und enthalten keine fest eingebauten Hörspielinhalte.

Ein einzelner Node-Prozess bietet geringe Installationskosten und eine gemeinsame Zustandsquelle für Windows, iPad und Publikumsbildschirm. Browseroberflächen vermeiden native iPad-Werkzeuge und funktionieren mit lokalen Assets. Die enthaltene Windows-Laufzeit ermöglicht den Start per Doppelklick. Zwei kleine Laufzeitbibliotheken übernehmen WebSocket-Framing und ZIP-Verarbeitung. Die Wartung bleibt bei lesbaren ES-Modulen und Webstandards.

A, Live Server, hält die aktive Projektkopie und die monotone Uhr. B, Remote, sendet benannte Aktionen und simulierte Musikwerte. C, Player, lädt den Bildzustand unabhängig von B. D, Editor, speichert Projekte unabhängig von der laufenden Sitzung. Alle Live-Clients erhalten vollständige Snapshots. Die Verbindung transportiert keine Audiodaten.

## Stand 0.1 DEV

Zwei Abschnittstypen, optionale Live-Cues, zeitgebundene Bilder, manuelle Navigation, Pause, definierte Start-/Endbilder, explizite automatische Übergänge, Schwarzblende, harte Schnitte und Überblendung. Portable ZIP-Projekte mit versioniertem JSON und relativen Medienpfaden. Touch-Remote mit XY/Z, Präsenz, Lautstärke, Simulatoranzeigen und Rollenaktivität. Windows-seitig bedienbarer Editor. Neutrales Demoprojekt mit fünf Abschnitten und sechs eigenen Testbildern.

Der Simulator liefert Beispielregionen dynamisch über den Server. Seine Steuerungsgrenze nimmt Normalwerte entgegen und liefert Beschriftungen, Spielart, Tonart und Rollen zurück. Ein späterer Adapter kann diese Klasse ersetzen. Die Zuordnung zu STROMSCORE bleibt offen. Alle Musikwerte und der Hörspieltransport sind ausschließlich simuliert.

## Praktische Abnahme vor weiteren Entwicklungen

Windows 11 x64 starten und Firewallfreigabe im privaten Netzwerk prüfen. iPad im TP-Link-WLAN verbinden. Home-Bildschirm und Safari-Gesten auf realer Hardware prüfen. Zweitbildschirm einschließlich Vollbild, Schwarzblende und Überblendungen beobachten. Den vollständigen Demoablauf mehrfach mit längeren Erzählungen, Pause, Bildrücksprüngen und temporärem WLAN-Ausfall spielen. Eigenes Projekt exportieren, auf zweitem Windows-Rechner importieren und ohne Internet öffnen. Danach konkrete Bedienungsrückmeldungen gemeinsam auswerten.

Diese praktische Abnahme steht aus. Die Browser-Simulation ersetzt sie nicht. Nach Übergabe dieses Prototyps wird die Entwicklung angehalten.

## Geplante Erweiterungen

- Bidirektionale Kommunikation mit STROMSCORE 4.0 und Übernahme realer Custom-Stimmungsfelder. Protokoll und Adapter gemeinsam mit dessen Entwicklung definieren.
- Studio-One-Transport, Szenensteuerung und echte Synchronisation mit Hörspielausschnitten. Die simulierte Uhr durch eine verlässliche Transportquelle ergänzen.
- Score-Lautstärke in Studio One steuern. Präsenz und Pegel weiterhin getrennt behandeln.
- MIDI-Controller und Fußtaster als zusätzliche Eingabewege für dieselben Serveraktionen.
- Optionale intelligente Bildkopplung mit XY-Bewegungen, Mindeststandzeiten, Haltefunktion und bewusstem Überschreiten von Schwellen. Hysterese und explizite Freigaben müssen verhindern, dass kleine musikalische Bewegungen neue Bilder auslösen.
- Musikalische und visuelle Ereignisse koppeln. Kamerafahrten und langsame Zoombewegungen ergänzen.
- Bühnenhärtung mit Sitzungsschutz, differenzierten Clientrechten, optionalem lokalem TLS, Wiederherstellung, Notfallbedienung und umfassenderer Medienprüfung.

Eine Audioengine, VST-Hosting und eine DAW-Nachbildung gehören nicht zur Architektur dieses Projekts. Das separate STROMSCORE-Repository wird durch diesen Auftrag nicht verändert.
