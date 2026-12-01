# Testbericht · 0.1 DEV

Stand 1. Dezember 2026. Ausgeführt auf Linux mit Node.js 24.22.3 und lokalem Chromium über Playwright 1.57.0. Kein tatsächlicher Windows- oder iPad-Hardwaretest wurde durchgeführt.

## Automatisierte Ergebnisse

`npm test` führt sechs Tests aus, alle bestanden. Geprüft werden freie/feste Abschnitte, unbegrenzte Live-Dauer, Startbilder, Uhrpause/Fortsetzung, Warten am Abschnittsende, optionale Live-Cues, automatische Übergänge, wiederholte und veraltete Befehle, Projektvalidierung, Bildimport, Speichern/Laden, portable ZIP-Rundläufe und die Gestenberechnung beim Fingerwechsel.

`npm run test:browser` führt 14 funktionale Prüfungen aus, alle bestanden. Die Prüfung verwendet einen eigenen Server und temporäre Daten.

- Lokale Laufzeit ohne externe Requests, zwölf dynamische Regionen und neun Rollen.
- iPad-Querformat 1180 × 820 ohne Scrollen.
- Player zeigt Bild ohne Bedienelemente.
- Mehrclient-Synchronisation musikalischer Werte.
- Chromium-CDP-Touchsimulation mit einem und zwei Fingern. Z verändert sich, XY bleibt beim Fingerwechsel stabil.
- Zeitgesteuerter Abschnitt und Uhrpause/Fortsetzung.
- Schwarzblende und konfigurierte Überblendungsdauer im Player.
- Zugangsschlüssel und Sperre fremder HTTP-Ursprünge.
- 20 identische WEITER-Nachrichten ergeben einen Abschnittswechsel.
- Remote-Netzwerkunterbrechung/Wiederverbindung bei erhaltenem Playerbild und Abschnitt.
- Editor-Neuanlage, Bildimport, Reihenfolge, Startbild, Speichern/Laden und ZIP-Export/Import.
- Fehlendes Startbild ergibt Schwarz.
- Gleichzeitiger Editorzugriff führt zu erkanntem Speicherkonflikt.
- Bildschirmgrößen 1024 × 768, 1366 × 768 und 390 × 844 ohne horizontales Scrollen. Querformate ohne vertikales Scrollen.

Es wurden keine JavaScript-Laufzeitfehler in der überwachten Remote registriert. Screenshots von Remote und Editor wurden zur visuellen Prüfung erzeugt. Die Modellprüfung verwendet eine kontrollierte Uhr und prüft das Verhalten unabhängig von realen Wartezeiten.

`npm audit --omit=dev` meldet zum Prüfzeitpunkt null bekannte Schwachstellen. Die Bibliotheken sind mit `ws` 8.23.1 und `fflate` 0.8.3 festgelegt.

## Grenzen der Prüfung

Die Netzwerksimulation unterbindet externe Browserrequests und unterbricht die Remote-Verbindung. Eine echte Router-/Funkstörung wurde nicht erprobt. Das Testverfahren weist vollständig lokale Ressourcen nach, ersetzt jedoch keine vom Internet physisch getrennte Windows-/iPad-Probe.

Überblendungen wurden im DOM einschließlich Dauer und Schwarzblende geprüft. Visuelle Qualität auf dem Publikumsbildschirm, Safari-Multitouch, iPad-Home-Bildschirm, Windows-Firewall und Startdateien müssen praktisch abgenommen werden. In 0.1 DEV gibt es keine Audioausgabe und keine echte Verbindung zu STROMSCORE oder Studio One.

Das portable Windows-ZIP enthält Node.js 24.23.0 x64, dessen Archiv beim Bau gegen die offizielle SHA256-Datei geprüft wird. Paketstruktur und PE-Dateisignatur der enthaltenen Windows-Laufzeit werden geprüft. Die Anwendung wird zusätzlich mit einer entpackten Kopie und der Linux-Node-Laufzeit gestartet. Die mitgelieferte node.exe wurde hier nicht ausgeführt.

## Praktisches Abnahmeprotokoll

1. ZIP auf Windows 11 entpacken und beide Startwege erproben.
2. Mit iPad und Windows im privaten Reiserouter-WLAN verbinden. Internet trennen.
3. Einfingerbewegung, Zweifingerspreizen, Fingerwechsel, Regler und WEITER im Querformat prüfen.
4. Demo von Anfang bis Ende spielen. Im freien Abschnitt beliebig lange verweilen, zurückspringen und anschließend zum festen Abschnitt wechseln.
5. Pause/Fortsetzen und Warten am Ende der festen Abschnitte beobachten.
6. Zweitbildschirm mit F11 betreiben. Überblendung, harten Schnitt und Schwarzblende ansehen.
7. iPad-WLAN kurz ausschalten und wieder einschalten. Windows-/Playerbedienung und den unveränderten Abschnitt prüfen.
8. Eigenes Projekt exportieren, auf zweitem Rechner importieren und offline starten.

Die praktische Abnahme bleibt offen. Nach Übergabe erfolgt der vereinbarte Entwicklungsstopp.
