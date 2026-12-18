# LIVE-SERIES-Oberfläche für STROMSCHLAG LIVE 0.3 DEV

Basis: dev/windows-midi-services-04, bccf92198f1fb0ca927d6c08c5cf0e00d67a418f.
Referenz: Stromclip release/1.0, LIVE-SERIES-DESIGN.md, originales Logo und Selawik Bold 1.01.

Die Bedienoberflächen (Start, Vorbereitung, Remote, Editor und Einrichtung) übernehmen Anthrazit #15191E, Display #090D11, Bedienelemente #272D34, Gold #E0AA5A, Auswahl #76542C, Signalgrün #77C4A2 und Rahmen #39434D. Das originale Herstellerlogo und die originale Produktschrift sind lokal enthalten. Keine externen Fonts oder Laufzeitanfragen.

Das XY-Feld verwendet weiterhin die vom Plugin gelieferten Polygone. Ausschließlich ihre Darstellungsfarben ändern sich. Audio, Instanzzuordnung, Gesten, Parameter, Projekte, Transportprotokolle, WinMM und Studio-One-Surface werden nicht umgebaut. Der Publikumsplayer bleibt eine reine Bildausgabe ohne Produktgrafik. Das ZERO-LATENCY-Feld der Audio-Plugins wird nicht übernommen: Es wäre für diese Netzwerksteuerung eine falsche Aussage.

Eine bereits doppelt vorhandene DAW-STOPP-Schaltfläche mit identischer HTML-ID wurde auf die vorhandene funktionale Schaltfläche reduziert. Die gemeinsame Button-Darstellung respektiert jetzt ausdrücklich das hidden-Attribut. So erscheint DAW STOPP nur im zugehörigen Modus.

## Design-Update für das vorhandene Windows-Paket

`downloads/STROMSCHLAG-LIVE-0.3-DEV-LIVE-SERIES-Design-Update.zip` enthält ausschließlich geänderte Browserdateien, Logo, Schrift und Lizenzhinweise. Keine neue Windows-Laufzeit und kein neuer MIDI-Adapter. Grundlage ist das unveränderte portable Windows-Paket 0.3 DEV (SHA256 661d8bdb16fec0c210e3c3e5248d990f7a394701423da17d9ba35d0a0658074e).

Wichtig: Die Vorbereitung im Update wurde ausdrücklich aus dev/studio-one-0.3 übernommen und nur gestaltet. Damit wird keine Voraussetzungserkennung aus Auftrag 04 in ein Paket ohne zugehörigen Server eingebaut. Der Quellbranch enthält weiterhin seine vorhandene Erkennung; das Update für 0.3 fügt sie nicht hinzu.

1. LIVE über Strg+C im Konsolenfenster beenden.
2. Den bisherigen vollständigen Programmordner kopieren, z. B. als StromschlagLive-Design. Datenordner mitkopieren.
3. Das Design-Update in diese Kopie entpacken. Den enthaltenen public-Ordner mit dem vorhandenen public-Ordner zusammenführen und die enthaltenen Dateien ersetzen. Nicht in public/public entpacken.
4. In der Kopie Start-Lokal.cmd oder Start-WLAN.cmd starten. Browser vollständig neu laden (Windows: Strg+F5, iPad: Seite neu öffnen).

Projektdateien und bestehende Laufzeit bleiben erhalten. Zurückwechseln: die unveränderte Originalkopie starten; immer nur einen Server gleichzeitig betreiben.

## Prüfung

17/17 bestehende Programmtests bestanden. Die 14 allgemeinen Browserprüfungen sowie die vollständigen Musikadapter- und DAW-Oberflächenabläufe bestehen mit dem neuen Design. Der vorhandene Pixeltest wurde auf die absichtlich geänderte Feldfarbe #3F3435 aktualisiert; seine Polygonprüfung bleibt bestehen.

Browserprüfung unter Chromium/Playwright: Offlinebetrieb, Ein-/Zweifingergesten, bidirektionale Parameter mit Protokoll-Prüfgegenstelle, Reconnect ohne Replay, unabhängiger Player, Bildwechsel, Schwarzblende, ZIP-Projekte, Score-Fader und Layouts 1180×820, 1024×768, 1366×768 sowie mobiles Hochformat. Die originale Schrift und das Logo sind über den unveränderten Server abrufbar.

Die Browserabläufe verwenden Prüfgegenstellen. Dies ersetzt keine erneute Windows-, Safari-/iPad- oder Studio-One-Hardwareabnahme. STROMSCORE wurde nicht geändert. Die bisherige Windows-ZIP 0.3 wird nicht überschrieben.
