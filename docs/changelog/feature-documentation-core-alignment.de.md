# Dokumentation und Hostverträge

**Feature-Zweig:** feature-documentation-core-alignment

## Gemeinsame Beitragsstruktur

Die Hinweise für Mitwirkende folgen der zusammengeführten X-SSO-Grundlage; modulspezifische Anforderungen stehen in einem eigenen Abschnitt. Autorenvorlagen und Dokumentationsprüfung verwenden dieselbe rollenspezifische Struktur. XML-Dateien verwenden vier Leerzeichen zur Einrückung, ohne Übersetzungswerte zu ändern. Die Prüfung der Routenmetadaten verlangt ausdrückliche Pfad- und Zugriffsangaben; vorhandene modulspezifische Sicherheitsprüfungen bleiben erhalten.

## Rollenspezifische Autorenvorlagen

Die Autorenvorlagen nennen README, USAGE und TECHNICAL im Titel und in sichtbaren Anweisungsmarkern. Jeder Abschnitt erklärt Zielgruppe und benötigten Inhalt. Die Validierung lehnt unvollständige Autorenmarker in veröffentlichten Dokumenten einschließlich Kommentaren und Codebeispielen ab; Tests verhindern wiederholte oder dem falschen Dokumenttyp zugeordnete Hinweise.

## Modulspezifische Dokumentation

Info, Anwendung und technische Referenz beschreiben konkrete Aufgaben, Einrichtung, öffentliche Schnittstellen und Betriebsgrenzen dieses Moduls in allen vier Sprachen. Die Anwendung enthält Abläufe und erwartete Ergebnisse, die Referenz Administratorfelder, installierte Befehlssyntax und eigene Quelldateien. Marketplace-Links führen zum selben Paket. Prüfungen lehnen allgemeine Fülltexte ab und vergleichen dokumentierte Felder und Befehle mit Manifest und realer CLI-Registrierung.

## Strukturierte Dokumentation

Info, Anwendung und Technik bilden vollständige lokalisierte Dokumentfamilien im Modulmanifest. Einführung, praktische Abläufe und aktuelle API-/Konfigurationsverträge besitzen eigene Ansichten. Strikte Gliederungs-, Verweis- und Dateinamenprüfungen laufen in eigenständigen Tests und CI. Quelldateilinks folgen dem Standardzweig; Änderungslinks behalten kurze Commitbezeichnungen.

## Gatewaydiagnosen

Laufzeitdiagnosen verwenden das Logging-Gateway des Hosts und dessen Ausgaberichtlinie. Befehlsberichte nutzen Terminalausgaben. Die Prüfung nativer Konsole umfasst Modul-JavaScript einschließlich Aliasen und berechneter Zugriffe. Anbieterlebenszyklen, Berechtigungen und Anleitungsabschluss-IDs bleiben erhalten.

## Aussagekräftige Bindungsnamen

Die Syntaxbaumprüfung erfasst JavaScript- und TypeScript-Quelltext, Werkzeuge, Tests und Testdaten ohne Altbestands- oder Dateiausnahmen. Sie prüft Laufzeitbindungen, Signaturparameter, private Mitglieder sowie eigene zusammengesetzte Typ- und Methodennamen. Übliche Kurzformen bleiben als direkte Namen wie `db`, `this.db`, `args` und LDAP-`dn` zulässig. Zusammengesetzte Namen schreiben andere Kurzformen als Maßeinheiten aus, auch bei übernommenen Bezeichnern: `DatabaseExecutor`, `KeyringDatabaseExecutor`, `createDatabaseExecutor`, `baseDistinguishedName` und `registerStaticDirectory`. Undurchsichtige Kurzformen, nummerierte Platzhalter und verwendete ignorierte Bindungen lassen die Prüfung fehlschlagen. Ein ungenutztes, nicht exportiertes `_`, `id` und arithmetische `i`/`j`/`k`-Zähler behalten ihre festgelegten Rollen. Generische Typparameter, kanonische Abhängigkeits- und Plattformnamen sowie öffentliche Nutzdatenschlüssel behalten ihre Verträge. Eigene API-Deklarationen, Importe, Exporte und Aufrufer verwenden denselben Namen; reine Umbenennungsaliase einschließlich Typaliasen schlagen fehl. Regressionstestfälle sichern die Unterscheidung direkter und zusammengesetzter Namen sowie kanonische Plattform-APIs. Lokalisierte Handbücher, Beitragsrichtlinien, Modulversionen, Sperrdateien und Paketprüfsummen sind synchronisiert. Maßeinheiten wie `ms`, `sec`, `px`, `rad` und `deg` bleiben in zusammengesetzten Namen abgekürzt. Zeit- und Pixelangaben verwenden wieder Formen wie `INVITE_EXPIRY_MS`, `timeoutMs` und `widthPx`. Regressionstestfälle sichern die Einheitenausnahme, ohne undurchsichtige benachbarte Wörter zuzulassen.

## Commits

- [c0dde31](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/c0dde315cdeeadec8ff3a04b675bac27cb2c7a10)
- [4ab4b9e](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4ab4b9e56f66725ebbba6e68119315d88746bf83)
- [47e398a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/47e398a31fbdaf984827cc0934102f60ee8b2836)
- [4b2745a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4b2745a8cbb3be64b2a0079931350cfbea63dadb)
- [33e5b34](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/33e5b3468e3ad19a327401320b39864cec12fba1)
- [14b57cf](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/14b57cf2c76b2ea638368f7a5a5356b3822d5e9c)
- [b5d12ac](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/b5d12ac9acdcda84e6ecbf39f7dd68cbc811528c)
- [aeb4b77](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/aeb4b776af9c7e7e41d70da86e4f0d6354a1b366)
