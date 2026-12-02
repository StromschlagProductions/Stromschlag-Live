# Gemeinsamer Betrieb · STROMSCHLAG LIVE 0.3 DEV und STROMSCORE 4.0 DEV

Voraussetzung ist STROMSCORE mit der Schnittstelle `stromscore.live/1` entsprechend Partnercommit `74e7db5`. Beide Programme laufen unter demselben Windows-Benutzer auf demselben Rechner. Der iPad-Browser verbindet sich mit LIVE, der LIVE-Server verbindet sich lokal mit genau einer ausdrücklich gewählten Plugininstanz.

1. STROMSCORE im vorgesehenen Host öffnen und **MIDI / CC → STROMSCHLAG LIVE zulassen** aktivieren. Unter **LIVE-Verbindungsdaten …** die Instanzkennung ablesen.
2. LIVE über `Start-Lokal.cmd` oder bewusst über `Start-WLAN.cmd` starten. **Musik vorbereiten** öffnen und die Liste aktualisieren. Die genaue Kennung auswählen und zuordnen. Mehrere Einträge werden getrennt dargestellt. Es erfolgt keine automatische Auswahl.
3. In der Remote den gewünschten Stil wählen. Für persönliche Felder zunächst CUSTOM wählen, dann ein vorhandenes Feld aus der gelieferten Bibliothek auswählen. Feldwahl und Stilwahl sind getrennte Pluginaktionen.
4. XY, Zweifinger-Unruhe, DICHTE und Harmoniesperre verwenden. ALTERNATIVE und ZURÜCK folgen dem tatsächlichen Pluginstatus. Musikstart und Vorhören werden im Plugin beziehungsweise Host bedient.
5. Storyboards im Cue Editor vorbereiten und ausprobieren. Der Präsentationsablauf bleibt von der Musikverbindung unabhängig.

„Angefragt“ beschreibt die aktuelle musikalische Anforderung. „Übernommen“ zeigt die letzte beobachtete tatsächliche Spielart. Eine angenommene Bedienung kann erst später musikalisch wirksam werden. Ausstehende Übernahmen und Alternative-Suche erscheinen kompakt in der Remote. Bei fehlender oder veralteter Hostbeobachtung bleiben Daten als letzte Beobachtung erkennbar. Daraus wird keine neue Aktivität berechnet.

Nach einem vorübergehenden Verbindungsabbruch wird dieselbe Kennung wieder verbunden. Musikbefehle während der Unterbrechung werden verworfen. Ein verlorenes Ergebnis wird nicht automatisch wiederholt. Nach einer neuen Freigabe oder einem Pluginneustart die neue Instanzkennung ausdrücklich zuordnen. Bei `stale_library` oder „Feld wird bearbeitet“ die aktuelle Auswahl prüfen und bei Bedarf bewusst neu wählen.

Der private Plugin-Deskriptor liegt standardmäßig unter `%APPDATA%\Stromschlag Audio\STROMSCORE\live\<instanceId>.json`. Dateien enthalten lokale Token. Diese Dateien weder weitergeben noch in Präsentationen kopieren. Der iPad-Link benötigt ausschließlich den anderen, von LIVE erzeugten WLAN-Zugangsschlüssel.

0.3 ergänzt dafür einen separat freizugebenden Studio-One-Surface-Prüfadapter. Seine tatsächliche Pro-8-Verträglichkeit ist offen. Der Score-Fader verwendet dessen Mixerweg und verändert keine STROMSCORE-Parameter. Der bisherige simulierte Uhrmodus bleibt ausdrücklich gekennzeichnet verfügbar. Die Einrichtung steht in STUDIO-ONE-EINRICHTUNG.md. Windows-, Studio-One-, Router- und iPad-Hardwaretests folgen in der praktischen Abnahme.

Verbindliche Partnerdokumentation und unveränderter Testclient stammen aus dem dokumentierten Partnerstand. [Schnittstellenvertrag](https://github.com/StromschlagProductions/Stromscore-vst/blob/74e7db5/docs/development/4.0/LIVE_INTERFACE.md)
