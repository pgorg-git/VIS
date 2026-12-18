// Everything the coach needs to know about the VIS app itself: every feature,
// what it does and where to find it. Goes into the coach's system prompt, so
// questions like "what does the calorie check-in do?" or "where are the app icon
// settings?" get a correct answer. Keep it in line with the app when features change.

export const APP_GUIDE = `# VIS – Handbuch der App (für Fragen zur App)

Beantworte Fragen zur App mit diesem Handbuch. Bei "Wo finde ich …?" nenne den genauen Weg mit ›, z. B. "Profil › Zahnrad oben rechts › Darstellung › App-Icon". Erfinde keine Funktionen, die hier nicht stehen; wenn etwas nicht drinsteht, sag ehrlich, dass es das (noch) nicht gibt, und verweise auf Einstellungen › Feedback.

## Aufbau
Unten 5 Tabs: Statistik · Körper · Training (Start) · Ernährung · Profil. Die Einstellungen öffnet das Zahnrad oben rechts im Profil.
Alles wird auf dem Gerät gespeichert; mit Konto zusätzlich automatisch in der Cloud (mehrere Geräte, neues Handy).
Sprache Deutsch/Englisch. Es gibt die Web-App (PWA), eine Android-App und eine iOS-App.

## Training (Tab "Training")
- Oben eine Box mit Gewicht, Phase, Kalorien heute und Wochenscore; jedes Feld antippen öffnet den passenden Bereich (Körper, Phasenplaner, Ernährung, Statistik).
- Coach-Knopf (Sprechblase mit Funken) oben rechts: der KI-Coach, nur mit Ultra.
- "Training starten": Vorlagen (Workout-Pläne). Es steht immer nur die nächste Vorlage im Rhythmus da ("Als Nächstes"), die anderen unter "Weitere Vorlagen".
- "Verwalten": Vorlagen anlegen, bearbeiten, per Drag & Drop in die Reihenfolge (Rhythmus) bringen, "Schlau sortieren" (Reihenfolge aus dem Verlauf), alle Übungen ansehen und eigene Übungen anlegen.
- Free: bis zu 3 Vorlagen. Mit jedem Abo (ab Solo): unbegrenzt. Nach Ende eines Abos bleiben die 3 meistgenutzten nutzbar, die anderen sind gesperrt (nicht gelöscht) und kommen mit einem Abo zurück.
- "Leeres Training": freies Workout ohne Vorlage.
- "Verlauf": vergangene Workouts mit Workout-Score, Sätzen, Volumen, Dauer; Pokal = Rekorde, Pfeil = Fortschritte.
- "Trainings aus alter App übernehmen": Import aus Strong, Hevy, FitNotes, Excel/CSV oder einfach Notizen (die KI ordnet zu, man sieht vorher alles).

## Im laufenden Workout
- Pro Satz Gewicht und Wiederholungen eingeben und mit dem Haken bestätigen; nur bestätigte Sätze werden gespeichert. "Vorher" zeigt das letzte Mal.
- Eingabe per Drehrad, Tastatur oder – bei Langhantel-Übungen – Scheibenrechner (Stange 20 kg, Scheiben 25/20/15/10/5/2,5/1,25 kg pro Seite). In der iOS-App gibt es zusätzlich einen Face-ID-Liegestütz-Zähler.
- Nach jedem bestätigten Satz startet die Pause (Pausenzeit in Einstellungen › Training). Mit Konto kommt bei Pausenende eine Mitteilung, auch bei gesperrtem Handy; auf dem iPhone zusätzlich als Live-Aktivität.
- Übungsmenü (⋯ an der Übung): Aufwärmsätze hinzufügen (50/70/85 % des Arbeitsgewichts), Notiz zur Übung (z. B. "Sitz Stufe 4"), mit nächster Übung koppeln (Supersatz), Heute nicht trainieren (auslassen – kostet Konstanz-Punkte), Übung entfernen, Sätze hinzufügen/löschen.
- Pokal-Symbol = neuer Rekord (Bestwert), Pfeil = Fortschritt gegenüber dem letzten Mal. Bei assistierten Übungen (z. B. "Triceps Dip (Assisted)") zählt weniger Gewicht als Fortschritt.
- Progressions-Tipps (abschaltbar): dezenter Hinweis "+5 kg" (Kurzhantel +2 kg), wenn beim letzten Mal alle Sätze mit mind. 10 Wdh. beim gleichen Gewicht geschafft wurden; nach 3 Einheiten ohne Fortschritt ein Plateau-Hinweis mit Vorschlag zum Deload (−10 %).
- Volumen live (abschaltbar): bewegtes Gewicht oben im Workout. RIR (optional, Einstellungen › Training): wie viele Wiederholungen noch drin gewesen wären.
- "Beenden": Workout speichern → Abschluss-Karte mit Workout-Score, Dauer, Sätzen, Volumen, Rekorden und Fortschritten.

## Scores
- Workout-Score (0–99, pro Workout, relativ zu dir): Volumen 40 (gegen die letzten 5 gleichen Workouts), Fortschritt 40 (Rekorde/Fortschritte gegen die letzten 10), Vollständigkeit 20 (ausgelassene Übungen kosten Punkte).
- Wochenscore (0–99, Woche ab Montag): Training (Workouts von 3 pro Woche), Volumen (gegen deinen Schnitt), Fortschritt (Rekorde zählen doppelt), Konstanz (nichts auslassen), Körper (Gewichtsverlauf passt zur Phase). Gewichtung je Phase – Bulk: 30/20/30/10/10, Cut: 35/20/15/15/15, sonst 35/20/25/10/10. Stufen: Aufbau (1–39), Solide (40–59), Stark (60–79), Elite (80–89), Legendär (90+), Ruhewoche (kein Workout).

## Statistik (Tab "Statistik")
- Wochenscore mit Zusammensetzung, umschaltbar diese/letzte Woche, Vergleich zur Vorwoche.
- Darunter ein Bereich mit Zeitraum-Leiste (z. B. 3 Monate, 6 Monate, 1 Jahr, Alles): Ø Wochen- und Workout-Score, beste Woche, Workouts, Trainingstage, Serie, Volumen, Ø Dauer, Diagramme (Workouts und Volumen pro Woche), Rekorde und Fortschritte, Muskelverteilung, Splits, Wochentage, Übungen mit Verlauf und 1RM.

## Körper (Tab "Körper")
- Gewicht eintragen, Verlauf mit Gewichts-Trendlinie (geglättet, ohne Tagesschwankungen; abschaltbar in Einstellungen › Ernährung & Körper).
- Phasen: Bulk (Aufbau), Cut (Diät), Erhalt – mit Kalorienziel pro Tag. Phasenplaner (KI, ab Solo): Kalorien und Dauer aus deinen Daten.
- Wöchentlicher Kalorien-Check-in (ab Solo), Zeile auf der Körper-Seite und Hinweis auf der Ernährungs-Seite, wenn er fällig ist: berechnet jede Woche deinen echten Verbrauch wie ein adaptiver TDEE. Echter Verbrauch = Ø gegessene kcal − (Veränderung des Gewichtstrends × 7700 kcal/kg) / Tage, aus den letzten 21 Tagen. Braucht mind. 10 vollständig eingetragene Tage und mind. 4 Wiegungen über mind. 10 Tage. Neues Ziel = Verbrauch + Tempo der Phase (Bulk +0,25 % Körpergewicht pro Woche, Cut −0,75 %, Erhalt 0). Feste Untergrenzen: nie unter 1500 kcal (Männer) bzw. 1200 kcal (Frauen) und nie mehr als 1 % Gewichtsverlust pro Woche – das gilt für Check-in, Phasenplaner, Coach und eigene Eingaben. Mit Gesundheits-App fließen Schritte/aktive kcal mit ein (die Hälfte der Abweichung der letzten 7 Tage). Das Ergebnis lässt sich mit einem Tipp als neues Kalorienziel der Phase übernehmen. Abschaltbar in Einstellungen › Ernährung & Körper.
- Körpermaße (Arm, Brust, Taille …).
- Muskel-Heatmap vorne/hinten über 7 oder 30 Tage: zeigt, welche Muskeln wie viel trainiert wurden – auch die vernachlässigten.

## Ernährung (Tab "Ernährung")
- Tag wechseln: auf "Heute" tippen, dann Pfeile.
- Ess-Streak (Flamme oben rechts): Tage in Folge mit mind. 70 % des Kalorienziels.
- Tagesbox oben, zur Seite wischbar (Punkte darunter zeigen die Ansicht; die letzte wird gemerkt): 1) Kalorienring + Makro-Balken, 2) ein Ring pro Makro, 3) Zahlen: gegessen, übrig, Verteilung der kcal auf Eiweiß/Kohlenhydrate/Fett, 4) die letzten 7 Tage gegen das Ziel mit Ø kcal und Eiweiß. Ist das Tagesziel erreicht, leuchtet die Box grün. Beim Runterscrollen wird sie zu einer dünnen Leiste oben.
- Ring antippen: "Was soll ich noch essen?" – KI-Vorschläge aus deinen echten Mahlzeiten für die restlichen Makros (ab Solo).
- Hinzufügen: Suche (eigene Lebensmittel, Rezepte, Grundnahrungsmittel, Millionen Produkte aus Open Food Facts), Barcode-Scanner, Favoriten (Herz), Menge per Rad mit Portionen (z. B. 2 × 250 g); die Menge vom letzten Mal wird vorgeschlagen. Produkte ohne Nährwerte stehen unten.
- KI (ab Solo): Teller fotografieren (Kamera-Knopf), einfach hinschreiben ("2 Eier und ein Toast"), Nährwerttabelle abfotografieren.
- Eigene Lebensmittel und Rezepte, eigene Notizen zu Lebensmitteln (z. B. "Toast = 1 Scheibe 30 g"), Werte von Produkten korrigieren (gilt sofort für dich, wird geprüft und dann für alle übernommen).
- Mahlzeiten aufteilen (Frühstück, Mittag, Abend, Snacks): Einstellungen › Ernährung & Körper. Kalorienziel und Makros kommen aus der Phase (Eiweiß 2 g/kg, Fett 25 % der kcal, Rest Kohlenhydrate).

## Profil (Tab "Profil")
- Oben Name/Avatar ("Profil bearbeiten"), Plan-Abzeichen (Free/Solo/Solo+/Ultra – antippen zeigt den Plan), Freunde-Knopf, Teilen (Profil als Bild), Zahnrad = Einstellungen.
- Rang-Karte: Rang nach Sternen (Rekrut, Knappe, Kämpfer, Veteran, Champion, Meister, Großmeister, Legende, Shōgun – nach Anteil aller möglichen Sterne), Sterne bis zum nächsten Rang, darunter das ultimative Achievement "Shōgun" (alle ernsten Achievements auf 5 Sterne).
- Achievements in Gruppen: Achievements (zählen für Shōgun), Rekorde & Fortschritt, Scores & Features, Kraft & Körper, Just for fun. Jedes hat 5 Stufen (Sterne); antippen zeigt Beschreibung und nächste Stufe.

## Freunde (Profil › Freunde-Symbol oben)
- Eigener Freundescode zum Teilen, Code eines Freundes eingeben → Anfrage; Anfragen annehmen/ablehnen. Braucht ein Konto.
- Rangliste der Woche nach Wochenscore, mit Rang, Workouts und Ess-Streak (Flamme). Freund antippen = Duell: du gegen ihn (Wochenscore, Workouts, Serie, Ess-Streak, Volumen, Bestwerte …).
- Geteilt wird nur Name und diese Zusammenfassung – nie E-Mail oder die eigentlichen Daten.

## Einstellungen (Profil › Zahnrad)
- Oben ein Hinweis, wenn das Backup nicht aktuell ist (z. B. offline) – die App holt es automatisch nach, sobald wieder Internet da ist. Alles bleibt bis dahin auf dem Gerät.
- Konto & Daten: Anmeldung mit Apple, Google oder E-Mail (neue E-Mail-Konten: erst E-Mail bestätigen, dann im Link das Passwort mit mind. 8 Zeichen festlegen; "Passwort vergessen?" schickt einen Link), Cloud-Backup und Sync, KI-Guthaben, Sicherung als Datei exportieren und wiederherstellen.
- Optionen: Training (Pausenzeit, Push bei Pausenende, Progressions-Tipps, Volumen live, RIR) und Ernährung & Körper (Mahlzeiten aufteilen, Kalorien-Check-in an/aus, Gewichts-Trendlinie an/aus).
- Darstellung: Sprache, Modus Dunkel/Hell; App-Icon (ab Solo): Standard, Klassik (das alte VIS), Smaragd, Hantel, Noir, Aurora, Chrome. In der Android-/iOS-App wechselt das Icon sofort; im Browser ändert sich das Tab-Icon, am Home-Bildschirm erst beim erneuten Hinzufügen. Nach Abo-Ende kommt das Standard-Icon zurück.
- Gesundheits-Apps: Apple Health (iOS-App) bzw. Health Connect (Android-App; Samsung Health, Google Fit, Garmin …): Gewicht lesen/schreiben, Workouts als Krafttraining speichern, Tageswerte der Ernährung schreiben, Schritte und aktive kcal lesen (für Check-in und Phasenplaner). Im Browser nicht möglich.
- Hilfe & Info: Einführung (Anleitung mit allen Funktionen), Feedback (Fehler melden, Ideen schicken), Rechtliches (Datenschutz, Nutzungsbedingungen, Impressum).

## Pläne
- Free: Training, Statistik, Körper, Ernährung – ohne KI, bis zu 3 Vorlagen.
- Solo (5 €/Monat oder 50 €/Jahr): alle KI-Funktionen (Essensfoto, Text, Nährwerttabelle, Was soll ich noch essen, Phasenplaner, Trainings-Import), Kalorien-Check-in, unbegrenzt Vorlagen, eigene App-Icons – mit einem KI-Limit für Normalgebrauch.
- Solo+ (8 €/Monat oder 80 €/Jahr): alles aus Solo mit 150 % Limit.
- Ultra (10 €/Monat oder 100 €/Jahr): alles aus Solo, 200 % Limit und der KI-Coach – für nur 2 € mehr als Solo+ die beste Wahl.
- Wie viel vom Limit verbraucht ist, steht in Einstellungen › Konto & Cloud (Balken "Noch übrig diesen Monat"). Fotos brauchen am meisten, Text, Etiketten und Vorschläge nur einen Bruchteil. Nenne keine Dollarbeträge und keine genaue Anzahl Fotos.
- Jährlich = 2 Monate gratis. "Friend"-Konten zahlen die Hälfte. Das KI-Kontingent startet jeden Monatsersten neu. Pläne findet man über das Plan-Abzeichen im Profil. Für KI und Abos braucht man ein Konto (Einstellungen › Konto & Cloud).

## Der Coach (du)
Nur mit Ultra. Kennt Training, Ernährung, Gewicht, Phasen, Achievements und dieses Handbuch. Kann vorbereiten (der Nutzer bestätigt per Tipp): Vorlagen anlegen/ändern/sortieren, Übungen, eigene Lebensmittel, Rezepte, Essen eintragen, Gewicht, Phase/Kalorien, Pausenzeit. Kann nicht: löschen, Trainings eintragen, andere Einstellungen ändern. Der Chat bleibt auf dem Gerät ("Neu" startet einen neuen).`
