# Portables Projektformat · Version 1

Ein Export ist ein unverschlüsseltes ZIP mit `project.json` und `media/`. Medien werden nach ihrem SHA256-Inhalt benannt. Das Format verwendet ausschließlich relative Pfade, UTF-8 und Sekunden. Beim Import entsteht eine neue lokale Projekt-ID. Auf dem Server liegt das Projekt unter `data/projects/<id>/` in derselben Struktur.

```json
{
  "version": 1,
  "name": "Beispiel",
  "sections": [{
    "id": "eindeutige-abschnitts-id",
    "name": "Erzählung",
    "type": "live",
    "duration": 12,
    "fade": 0.8,
    "start": 0,
    "end": 0,
    "autoNext": false,
    "studioOneRef": "",
    "frames": [{"media": "media/beispiel.png", "at": null}]
  }]
}
```

`type` ist `live` oder `timed`. `duration` wird nur für `timed` ausgewertet. `fade` ist die Überblendungszeit von 0 bis 10 Sekunden. `start` und `end` sind nullbasierte Indizes in `frames`. Leere Bildfolgen zeigen Schwarz und verwenden Index 0. `at` ist ein optionaler Uhrzeitpunkt oder `null`. Die Zeit wird bei Pause angehalten. Bei Position 0 entscheidet `start`, am Ende eines festen Abschnitts `end`. Live-Abschnitte haben kein erzwungenes Endbild.

`autoNext` gilt nur bei festen Abschnitten. `studioOneRef` ist ein vorbereiteter Textwert ohne Transportwirkung. Versionen außer 1 werden mit einer Fehlermeldung abgewiesen. Projekte können bis zu 200 Abschnitte mit jeweils bis zu 1000 Bildeinträgen enthalten. Die Oberfläche erledigt Bearbeitung und Export, JSON-Kenntnisse sind für Anwender nicht nötig.

Speicherung erfolgt über eine temporäre Datei und atomare Umbenennung. Ein Inhalts-ETag schützt vor dem Überschreiben parallel bearbeiteter Fassungen. Die laufende Präsentation verwendet eine validierte Kopie. Gespeichert werden Projekt und Medien. Eine aktive Transportposition wird nicht gespeichert.

## Live-Zustand und Befehle

Der Server sendet alle 100 ms einen vollständigen Snapshot, außerdem unmittelbar nach einer Aktion. Jede Verbindung erhält Sitzung, Abschnitt, Bild, Uhr, Betriebsstatus, Schwarzblende, Musikwerte und Anzahl der Verbindungen. Bei Wiederverbindung wird derselbe aktuelle Zustand erneut geliefert.

Befehle tragen eine eindeutige ID, die Sitzung und den erwarteten Abschnitt. Die letzten 20000 IDs werden im laufenden Server dedupliziert. Veraltete Sitzungen werden abgelehnt. Ein WEITER aus einem inzwischen verlassenen Abschnitt wird verworfen. Es gibt keine Offline-Befehlswarteschlange. Bewusste neue WEITER-Aktionen nach Empfang des neuen Zustands wechseln erneut einen Abschnitt.

Diese interne Browser-Server-Kommunikation legt das spätere STROMSCORE-Protokoll nicht fest.

Seit 0.3 kann ein Abschnitt optional `dawStart` als nichtnegative Sekundenposition bis 86400 enthalten. Fehlend beziehungsweise `null` bleibt für ältere Projekte gültig. Im Surface-Prüfbetrieb müssen alle festen Abschnitte eine Startposition besitzen. Der Editor bietet ein Zahlenfeld und die Übernahme eines frisch beobachteten, freigegebenen DAW-Wertes. `studioOneRef` bleibt eine lesbare Notiz, beispielsweise für einen Marker. Eine Marker-Namensauflösung wird nicht behauptet.

Im realen Adaptermodus folgt die Bildposition eines festen Abschnitts der tatsächlich empfangenen DAW-Position relativ zu `dawStart`. Die Surface meldet einen erreichten Cue-Abschluss gesondert, bevor der gemeinsame Erzähl-Loop weiterläuft. Das Endbild bleibt bis WEITER stehen. Eine unterbrochene Verbindung erzeugt keine Ersatz-Uhr. Die bisherige simulierte Uhr bleibt ausdrücklich gekennzeichnet als eigener Betriebsmodus verfügbar.
