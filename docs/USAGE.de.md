# Anwendung

Erstellen und teilen Sie gemeinsame Zeichenflächen in Cognis.

## Voraussetzungen

Ein Administrator muss Whiteboard-Server und API-Schlüssel einrichten. Cognis und Browser müssen den Server erreichen. Bearbeitung erfordert Schreibzugriff auf die gewählte Tafel.

## Beispiele

**Dienst konfigurieren**

1. In der Administration die Nextcloud-Whiteboard-Einstellungen öffnen. Whiteboard-Server-URL und den passenden API-Schlüssel mit mindestens 16 Zeichen eingeben.
2. Die Bildgrenze in Bytes festlegen. Standard sind 1 048 576 Bytes; `0` deaktiviert eingefügte Bilder. Speichern und den Aktivierungstest vor dem Einschalten ausführen. Cognis und jeder Browser müssen den Server erreichen; ein Reverse-Proxy muss Websocket-Upgrades weitergeben.

**Erstellen, bearbeiten und teilen**

1. `/whiteboards` öffnen und Neues Board oder ein gespeichertes Board wählen. Vor dem Zeichnen auf die Verbindung warten. Bei mehreren gespeicherten Boards können Sie die Liste mit einem Teil des Titels filtern. Leeren Sie das Feld, um wieder alle Boards zu sehen. Als Besitzer können Sie den Titel mit einem Doppelklick bearbeiten und mit der Eingabetaste speichern.
2. Zeichen-, Formen-, Text- oder Auswahlwerkzeuge verwenden. Rückgängig/Wiederholen korrigiert Änderungen. Ziehen mit mittlerer Maustaste verschiebt nur die eigene Ansicht. Im Textfeld fügt die Eingabetaste eine neue Zeile ein. Strg+Eingabe speichert den Text. Das Textfeld wächst und schrumpft mit der Zeilenzahl. Ziehen Sie an einem seitlichen Griff, um Text umzubrechen und das Feld nach unten zu erweitern. Formatierungen gelten für das gesamte Feld oder den markierten Text. Ein Klick außerhalb speichert die Änderungen. Die Textfarbe bleibt beim Bearbeiten erhalten. Das Farbfeld zeigt die Farbe des ausgewählten Objekts. Auch nach einem Objektwechsel erscheint beim Aufheben der Auswahl wieder die ursprüngliche Zeichenfarbe. Die Pipette überträgt die Farbe auf das ausgewählte Objekt oder legt ohne Auswahl die Zeichenfarbe fest. Mit Esc verwerfen Sie ihn. Eine Änderung der Schriftgröße passt den Entwurf sofort an. Beim Speichern mit Strg+Eingabe bleibt die gewählte Größe erhalten. Ziehen Sie an einer Ecke, um den Text proportional zu skalieren. Die gegenüberliegende Ecke bleibt fest und der Text bleibt lesbar. Überlange Wörter nutzen den verbleibenden Platz in der Zeile vor dem Umbruch. Bei Text von rechts nach links bleibt die Lesereihenfolge beim Speichern und Ändern der Breite erhalten. Text kann nach einem Bindestrich umbrochen werden. Unterstreichungen und Durchstreichungen erscheinen in einem neuen Textfeld ab dem ersten eingegebenen Zeichen.
3. Als Besitzer Freigeben öffnen und Lese- oder Schreibzugriff vergeben. Nur lesende Empfänger können verschieben und zoomen, aber nicht bearbeiten. Linkfreigaben über ihren bereitgestellten Link öffnen, damit Cognis den Zugriff prüft.
4. Als Administrator gespeicherte Boards und Bereitschaft abfragen:

```sh
cognisctl modules:nextcloud-whiteboard:ping
cognisctl modules:nextcloud-whiteboard:whiteboards
```

Administration → Whiteboards bietet Alle, Aktive und Problematische sowie bestätigtes Löschen. Löschen entfernt gespeicherte Inhalte und widerruft Freigaben; ein späterer Ersatz ist leer und stellt keine gelöschte Zeichnung wieder her.

## Erwartete Ergebnisse

Berechtigte Teilnehmer sehen dieselbe Tafel. Zeichnungen werden synchronisiert; Verschieben betrifft nur Ihren Ausschnitt. Das Speichern einer temporären Zeichenfläche erstellt eine dauerhafte Kopie.

## Fehlerbehebung

Prüfen Sie bei Vorbereitungsfehlern Erreichbarkeit, Websocket-Proxy und Schlüssel. Lesezugriff blendet Bearbeitungsaktionen aus; Schreibzugriff vergibt der Eigentümer.
