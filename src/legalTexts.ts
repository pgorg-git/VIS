/**
 * Privacy policy, terms of use and imprint. The operator's name, address and e-mail are
 * not written here (public repo): they come from the `legal_info` table and are shown
 * wherever a section has `who: true`.
 *
 * When a text changes in substance, raise LEGAL_VERSION: every signed-in user is then
 * asked once to accept the new version (ConsentGate), and the acceptance is logged.
 */
export const LEGAL_VERSION = '2026-12-17'
/** Age from which someone may consent on their own: 16 (GDPR default), Austria 14 (§ 4 Abs. 4 DSG). */
export const MIN_AGE = 16
export const MIN_AGE_AT = 14

export type LegalDoc = 'privacy' | 'terms' | 'imprint'
export interface LegalSection { h: string; p: string[]; who?: boolean }

const DE: Record<LegalDoc, { title: string; sections: LegalSection[] }> = {
  privacy: {
    title: 'Datenschutzerklärung',
    sections: [
      { h: '1. Verantwortlicher', who: true, p: ['Verantwortlich für die Verarbeitung deiner Daten in VIS ist:'] },
      { h: '2. Das Wichtigste in Kürze', p: [
        'VIS funktioniert auch ganz ohne Konto: Dann bleiben alle Daten ausschließlich auf deinem Gerät.',
        'Mit einem Konto werden deine App-Daten als Backup in der Cloud gespeichert. Dazu gehören auch Gesundheitsdaten (z. B. Körpergewicht, Körpermaße, Ernährung und Training). Diese verarbeiten wir nur mit deiner ausdrücklichen Einwilligung.',
        'Wir zeigen keine Werbung, verwenden keine Tracking- oder Analyse-Tools und verkaufen keine Daten.',
      ] },
      { h: '3. Daten auf deinem Gerät', p: [
        'Trainings, Übungen, Vorlagen, Gewicht, Körpermaße, Phasen, Ernährungseinträge, Rezepte und Einstellungen werden lokal auf deinem Gerät gespeichert. Wenn du Apple Health oder Health Connect verbindest, liest bzw. schreibt VIS dort die von dir freigegebenen Werte; diese Verbindung läuft auf deinem Gerät.',
      ] },
      { h: '4. Konto und Cloud-Backup', p: [
        'Für ein Konto verarbeiten wir deine E-Mail-Adresse und dein Passwort (nur verschlüsselt als Hash gespeichert). Zur Bestätigung der Adresse erhältst du eine E-Mail. Meldest du dich mit Apple oder Google an, bekommen wir von dort deine E-Mail-Adresse (bei Apple auf Wunsch eine anonyme Weiterleitungsadresse), deinen Namen und eine Konto-Kennung – kein Passwort. Für diese Anmeldung gelten zusätzlich die Datenschutzbestimmungen von Apple bzw. Google.',
        'Mit Konto wird bei Änderungen automatisch ein Backup deiner App-Daten (siehe Punkt 3) hochgeladen, damit du sie wiederherstellen und auf mehreren Geräten nutzen kannst.',
        'Speicherort ist die Datenbank unseres Dienstleisters Supabase (Supabase Inc., USA) in einem Rechenzentrum in der EU (Irland). Die Übertragung ist verschlüsselt; jedes Konto kann nur auf seine eigenen Daten zugreifen.',
        'Rechtsgrundlage: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO); für Gesundheitsdaten deine ausdrückliche Einwilligung (Art. 9 Abs. 2 lit. a DSGVO).',
        'Aufbewahrung: Je nach Plan bleiben die 2 neuesten Backups und eines pro Tag für 1 bis 14 Tage. Nach 30 Tagen ohne neues Backup bleibt nur das neueste. Löschst du dein Konto, werden alle Daten in der Cloud sofort gelöscht.',
      ] },
      { h: '5. KI-Funktionen', p: [
        'Wenn du eine KI-Funktion nutzt (Essen per Foto oder Text, Nährwerttabelle, Vorschläge, Phasenplaner, Trainings-Import, KI-Coach), senden wir die dafür nötigen Inhalte – z. B. dein Foto, deinen Text und beim Coach eine Zusammenfassung deiner App-Daten – über unseren Server an Anthropic PBC (USA), die das Sprachmodell Claude betreibt.',
        'Nach den Bedingungen von Anthropic werden diese Daten nicht zum Training der Modelle verwendet und nur für begrenzte Zeit gespeichert. Die Übermittlung in die USA erfolgt auf Grundlage der EU-Standardvertragsklauseln (Art. 46 DSGVO).',
        'Damit wir dein KI-Limit berechnen können, speichern wir pro Nutzung Zeitpunkt, Art und Kosten (nicht den Inhalt).',
        'Rechtsgrundlage: Vertragserfüllung und, soweit Gesundheitsdaten betroffen sind, deine ausdrückliche Einwilligung. KI-Funktionen werden nur genutzt, wenn du sie selbst startest.',
      ] },
      { h: '6. Freunde', p: [
        'Wenn du die Freunde-Funktion nutzt, speichern wir einen selbst gewählten Namen und einen Freundescode. Angenommene Freunde sehen eine kleine Zusammenfassung (z. B. Wochenscore, Anzahl der Trainings, Rang, Bestleistungen) und dein Profilbild, falls du eines gesetzt hast (verkleinert) – nie deine E-Mail-Adresse. Entfernst du das Bild, wird es auch dort gelöscht.',
      ] },
      { h: '7. Lebensmittelsuche', p: [
        'Suchbegriffe und gescannte Barcodes werden ohne Bezug zu deinem Konto an die freie Datenbank Open Food Facts (Frankreich) gesendet. Dabei sieht Open Food Facts technisch deine IP-Adresse. Korrekturen, die du zu Produkten schickst, speichern wir mit deinem Konto.',
      ] },
      { h: '8. Benachrichtigungen, Mitteilungen und Feedback', p: [
        'Für Erinnerungen (z. B. Pausen-Timer) speichern wir die Push-Adresse deines Geräts; zugestellt wird über Apple bzw. Google. Du kannst das jederzeit in den Einstellungen deines Geräts abschalten.',
        'Wir können dir in der App Mitteilungen anzeigen (z. B. Neuerungen). Dafür speichern wir, welche du schon gesehen hast.',
        'Wenn du Feedback schickst, speichern wir deine Nachricht zusammen mit App-Version und Gerätetyp und senden sie samt deiner E-Mail-Adresse per E-Mail an den Betreiber. Der E-Mail-Versand läuft über Resend (Resend Inc., USA, auf Basis von Standardvertragsklauseln).',
      ] },
      { h: '9. Abos', p: [
        'Abos werden über den App Store (Apple) oder Google Play abgeschlossen und bezahlt. Zahlungsdaten erhalten wir nicht; wir erfahren nur, welcher Plan bis wann aktiv ist.',
      ] },
      { h: '10. Web-Version', p: [
        'Die Web-Version wird über GitHub Pages (GitHub Inc., USA) ausgeliefert. GitHub verarbeitet dabei technisch deine IP-Adresse, um die Seite auszuliefern.',
      ] },
      { h: '11. Empfänger im Überblick', p: [
        'Supabase Inc. (Datenbank, Anmeldung, Server – Daten in der EU), Anthropic PBC (KI), Apple Inc. und Google LLC (App Stores, Push, Gesundheits-Apps auf dem Gerät), GitHub Inc. (Web-Version), Resend Inc. (E-Mail-Versand von Feedback), Open Food Facts (Lebensmitteldaten, ohne Kontobezug). Mit unseren Dienstleistern bestehen Verträge zur Auftragsverarbeitung.',
        'Zugriff auf Kontodaten hat sonst nur der Betreiber, soweit das für Betrieb und Support nötig ist.',
      ] },
      { h: '12. Deine Rechte', p: [
        'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Deine Daten kannst du jederzeit unter Einstellungen › Konto & Daten als Datei exportieren.',
        'Deine Einwilligung kannst du jederzeit mit Wirkung für die Zukunft widerrufen – am einfachsten, indem du dein Konto unter Einstellungen › Konto & Daten löschst. Die bis dahin erfolgte Verarbeitung bleibt rechtmäßig.',
        'Für Anfragen schreib uns an die oben genannte E-Mail-Adresse. Du kannst dich außerdem bei der Österreichischen Datenschutzbehörde beschweren (Barichgasse 40–42, 1030 Wien, www.dsb.gv.at).',
      ] },
      { h: '13. Mindestalter', p: [
        `Ein Konto darfst du ab ${MIN_AGE} Jahren anlegen, wenn du in Österreich wohnst ab ${MIN_AGE_AT} Jahren (§ 4 Abs. 4 DSG).`,
      ] },
      { h: '14. Änderungen', p: [
        `Wenn sich diese Erklärung wesentlich ändert, informieren wir dich in der App. Stand: ${LEGAL_VERSION.split('-').reverse().join('.')}.`,
      ] },
    ],
  },
  terms: {
    title: 'Nutzungsbedingungen',
    sections: [
      { h: '1. Anbieter und Geltung', who: true, p: ['Diese Bedingungen gelten für die Nutzung der App VIS. Anbieter ist:'] },
      { h: '2. Leistung', p: [
        'VIS ist eine App zum Aufzeichnen von Training, Körperwerten und Ernährung. Die Grundfunktionen sind kostenlos. Zusätzliche Funktionen, z. B. KI-Funktionen mit einem monatlichen Limit, gibt es in kostenpflichtigen Plänen.',
        'Wir entwickeln VIS laufend weiter und können Funktionen ändern, ergänzen oder einstellen, soweit dir das zumutbar ist. Für bezahlte Pläne bleiben die zugesagten Kernleistungen bis zum Ende der bezahlten Laufzeit erhalten.',
      ] },
      { h: '3. Deine Gesundheit – kein medizinischer Rat', p: [
        'Du nutzt VIS auf eigene Verantwortung und eigenes Risiko.',
        'VIS ersetzt keine ärztliche, therapeutische oder ernährungswissenschaftliche Beratung. Inhalte der App – insbesondere Kalorien-, Makro- und Trainingsvorschläge sowie Antworten und Schätzungen der KI – sind unverbindliche Vorschläge und allgemeine Informationen. Sie beruhen auf Schätzungen und deinen eigenen Angaben und können ungenau oder falsch sein. Ob du einen Vorschlag übernimmst, entscheidest du selbst.',
        'VIS schlägt kein Kalorienziel unter 1500 kcal (Männer) bzw. 1200 kcal (Frauen) und keinen Gewichtsverlust von mehr als 1 % des Körpergewichts pro Woche vor. Auch innerhalb dieser Grenzen ist ein Vorschlag nicht für jede Person geeignet.',
        'Trainiere und ernähre dich auf eigene Verantwortung. Bei Vorerkrankungen, Schwangerschaft, Essstörungen oder Beschwerden sprich vorher mit einer Ärztin oder einem Arzt.',
        'Krafttraining und Sport sind mit Risiken verbunden, bis hin zu schweren Verletzungen. VIS sieht nicht, wie du trainierst: Für die richtige Ausführung, die Wahl der Gewichte, eine Sicherung (z. B. Spotter) und die Pausen bist du selbst verantwortlich. Hör bei Schmerzen, Schwindel, Atemnot oder Unwohlsein sofort auf und lass dich untersuchen.',
        'Nährwerte stammen teils aus Open Food Facts, von anderen Nutzerinnen und Nutzern oder aus Schätzungen der KI und können falsch sein. Prüf im Zweifel die Angaben auf der Verpackung, besonders bei Allergien und Unverträglichkeiten.',
      ] },
      { h: '4. Konto', p: [
        `Für ein Konto musst du mindestens ${MIN_AGE} Jahre alt sein (wenn du in Österreich wohnst: ${MIN_AGE_AT}) und eine eigene, gültige E-Mail-Adresse angeben. Halte dein Passwort geheim. Ein Konto ist nur für eine Person bestimmt.`,
      ] },
      { h: '5. Pläne und Zahlung', p: [
        'Kostenpflichtige Pläne werden über den App Store oder Google Play abgeschlossen. Für Zahlung, Verlängerung, Kündigung und Erstattung gelten die Bedingungen des jeweiligen Stores; kündigen kannst du dort jederzeit zum Ende der laufenden Periode. Alle Preise enthalten die gesetzliche Umsatzsteuer.',
        'Das KI-Limit gilt pro Kalendermonat. Nicht genutztes Guthaben verfällt am Monatsende.',
      ] },
      { h: '6. Faire Nutzung', p: [
        'Nutze VIS nicht missbräuchlich: keine automatisierten Zugriffe, kein Umgehen von Limits, keine rechtswidrigen oder beleidigenden Inhalte (z. B. in Freundes-Namen oder Feedback) und keine Versuche, auf fremde Daten zuzugreifen.',
      ] },
      { h: '7. Verfügbarkeit und Daten', p: [
        'VIS wird so bereitgestellt, wie es ist. Wir bemühen uns um einen störungsfreien Betrieb, garantieren aber nicht, dass die App jederzeit verfügbar, fehlerfrei und sicher ist, dass Fehler behoben werden oder dass du mit VIS bestimmte Ergebnisse (z. B. Muskelaufbau oder Gewichtsverlust) erreichst. Deine gesetzlichen Gewährleistungsrechte bei bezahlten Plänen bleiben unberührt.',
        'Erstelle für wichtige Daten zusätzlich eigene Sicherungen (Einstellungen › Konto & Daten › Sicherung als Datei).',
      ] },
      { h: '8. Haftung', p: [
        'Wir haften unbeschränkt für Vorsatz und grobe Fahrlässigkeit sowie für Personenschäden. Bei leichter Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Pflichten und begrenzt auf den typischerweise vorhersehbaren Schaden; im Übrigen ist unsere Haftung ausgeschlossen. Für Folgen von Entscheidungen, die du auf Grundlage von Vorschlägen der App triffst, und für Inhalte Dritter (z. B. Nährwerte aus Open Food Facts) haften wir im selben Umfang. Zwingende gesetzliche Ansprüche, insbesondere von Verbraucherinnen und Verbrauchern, bleiben unberührt.',
      ] },
      { h: '9. Kündigung', p: [
        'Du kannst dein Konto jederzeit unter Einstellungen › Konto & Daten löschen. Ein laufendes Abo kündigst du im jeweiligen Store. Bei schweren Verstößen gegen diese Bedingungen können wir ein Konto sperren oder löschen.',
      ] },
      { h: '10. Änderungen', p: [
        'Wenn wir diese Bedingungen ändern, informieren wir dich in der App und bitten dich um Zustimmung. Ohne Zustimmung kannst du die App weiter ohne Konto nutzen.',
      ] },
      { h: '11. Recht', p: [
        `Es gilt österreichisches Recht unter Ausschluss des UN-Kaufrechts. Als Verbraucherin oder Verbraucher behältst du den Schutz zwingender Bestimmungen des Landes, in dem du lebst. Stand: ${LEGAL_VERSION.split('-').reverse().join('.')}.`,
      ] },
    ],
  },
  imprint: {
    title: 'Impressum',
    sections: [
      { h: 'Angaben gemäß § 5 ECG und § 25 MedienG', who: true, p: [] },
      { h: 'Inhalt', p: ['App für Training, Körperwerte und Ernährung.'] },
    ],
  },
}

const EN: Record<LegalDoc, { title: string; sections: LegalSection[] }> = {
  privacy: {
    title: 'Privacy policy',
    sections: [
      { h: '1. Controller', who: true, p: ['The controller for the processing of your data in VIS is:'] },
      { h: '2. In short', p: [
        'VIS works without an account: then all data stays on your device only.',
        'With an account, your app data is backed up to the cloud. This includes health data (e.g. body weight, body measurements, nutrition and training). We only process it with your explicit consent.',
        'We show no ads, use no tracking or analytics tools and sell no data.',
      ] },
      { h: '3. Data on your device', p: [
        'Workouts, exercises, templates, weight, body measurements, phases, food entries, recipes and settings are stored locally on your device. If you connect Apple Health or Health Connect, VIS reads or writes the values you allow; this connection runs on your device.',
      ] },
      { h: '4. Account and cloud backup', p: [
        'For an account we process your email address and your password (stored only as a hash). You receive an email to confirm the address. If you sign in with Apple or Google, we receive your email address from them (with Apple optionally an anonymous relay address), your name and an account ID – no password. Apple’s or Google’s privacy policy also applies to that sign-in.',
        'With an account, a backup of your app data (see section 3) is uploaded automatically when something changes, so you can restore it and use it on several devices.',
        'It is stored in the database of our provider Supabase (Supabase Inc., USA) in a data centre in the EU (Ireland). Transfers are encrypted; each account can only access its own data.',
        'Legal basis: performance of the contract (Art. 6(1)(b) GDPR); for health data your explicit consent (Art. 9(2)(a) GDPR).',
        'Retention: depending on the plan, the 2 newest backups and one per day for 1 to 14 days are kept. After 30 days without a new backup only the newest is kept. If you delete your account, all cloud data is deleted immediately.',
      ] },
      { h: '5. AI features', p: [
        'When you use an AI feature (food by photo or text, nutrition label, suggestions, phase planner, workout import, AI coach), we send the content needed for it – e.g. your photo, your text and, for the coach, a summary of your app data – via our server to Anthropic PBC (USA), which runs the language model Claude.',
        'Under Anthropic\'s terms this data is not used to train models and is only stored for a limited time. The transfer to the USA is based on the EU standard contractual clauses (Art. 46 GDPR).',
        'To calculate your AI limit, we store the time, type and cost of each use (not the content).',
        'Legal basis: performance of the contract and, where health data is involved, your explicit consent. AI features only run when you start them.',
      ] },
      { h: '6. Friends', p: [
        'If you use friends, we store a name you choose and a friend code. Accepted friends see a small summary (e.g. week score, number of workouts, rank, best lifts) and your profile picture if you set one (scaled down) – never your email address. Removing the picture deletes it there too.',
      ] },
      { h: '7. Food search', p: [
        'Search terms and scanned barcodes are sent to the open database Open Food Facts (France) without any link to your account. Open Food Facts technically sees your IP address. Corrections you send for products are stored with your account.',
      ] },
      { h: '8. Notifications, messages and feedback', p: [
        'For reminders (e.g. the rest timer) we store your device\'s push address; delivery runs via Apple or Google. You can switch this off any time in your device settings.',
        'We may show you messages in the app (e.g. what\'s new). For this we store which ones you have seen.',
        'If you send feedback, we store your message together with the app version and device type and email it, with your email address, to the operator. Emails are sent via Resend (Resend Inc., USA, based on standard contractual clauses).',
      ] },
      { h: '9. Subscriptions', p: [
        'Subscriptions are bought and paid through the App Store (Apple) or Google Play. We never receive payment details; we only learn which plan is active until when.',
      ] },
      { h: '10. Web version', p: [
        'The web version is served via GitHub Pages (GitHub Inc., USA). GitHub technically processes your IP address to deliver the page.',
      ] },
      { h: '11. Recipients', p: [
        'Supabase Inc. (database, sign-in, server – data in the EU), Anthropic PBC (AI), Apple Inc. and Google LLC (app stores, push, health apps on the device), GitHub Inc. (web version), Resend Inc. (sending feedback emails), Open Food Facts (food data, no account link). Data processing agreements are in place with our providers.',
        'Otherwise only the operator has access to account data, as far as needed for running the service and support.',
      ] },
      { h: '12. Your rights', p: [
        'You have the right to access, rectification, erasure, restriction of processing, data portability and objection. You can export your data as a file any time under Settings › Account & data.',
        'You can withdraw your consent any time with effect for the future – most simply by deleting your account under Settings › Account & data. Processing until then remains lawful.',
        'For requests, write to the email address above. You can also complain to the Austrian Data Protection Authority (Barichgasse 40–42, 1030 Vienna, www.dsb.gv.at) or the authority in your country.',
      ] },
      { h: '13. Minimum age', p: [
        `You may create an account from the age of ${MIN_AGE}; if you live in Austria, from ${MIN_AGE_AT} (§ 4(4) DSG).`,
      ] },
      { h: '14. Changes', p: [
        `If this policy changes substantially, we will tell you in the app. Version: ${LEGAL_VERSION}.`,
      ] },
    ],
  },
  terms: {
    title: 'Terms of use',
    sections: [
      { h: '1. Provider and scope', who: true, p: ['These terms apply to the use of the VIS app. The provider is:'] },
      { h: '2. Service', p: [
        'VIS is an app for logging training, body values and nutrition. The basic features are free. Additional features, e.g. AI features with a monthly limit, come with paid plans.',
        'We keep developing VIS and may change, add or discontinue features where reasonable for you. For paid plans the promised core features remain until the end of the paid period.',
      ] },
      { h: '3. Your health – no medical advice', p: [
        'You use VIS at your own responsibility and risk.',
        'VIS does not replace medical, therapeutic or dietary advice. Content in the app – in particular calorie, macro and training suggestions as well as AI answers and estimates – consists of non-binding suggestions and general information. It is based on estimates and your own entries and may be inaccurate or wrong. Whether you follow a suggestion is your decision.',
        'VIS does not suggest a calorie target below 1500 kcal (men) or 1200 kcal (women), or weight loss of more than 1 % of body weight per week. Even within these limits a suggestion is not right for everyone.',
        'Train and eat at your own responsibility. With pre-existing conditions, pregnancy, eating disorders or complaints, talk to a doctor first.',
        'Strength training and sport carry risks, up to serious injury. VIS cannot see how you train: you are responsible for correct technique, the choice of weights, safety measures (e.g. a spotter) and rest. Stop immediately and get checked if you feel pain, dizziness, shortness of breath or unwell.',
        'Nutrition values come partly from Open Food Facts, other users or AI estimates and may be wrong. When in doubt check the packaging, especially with allergies and intolerances.',
      ] },
      { h: '4. Account', p: [
        `You must be at least ${MIN_AGE} years old (${MIN_AGE_AT} if you live in Austria) and use your own valid email address. Keep your password secret. An account is for one person only.`,
      ] },
      { h: '5. Plans and payment', p: [
        'Paid plans are bought through the App Store or Google Play. Payment, renewal, cancellation and refunds follow the terms of that store; you can cancel there any time to the end of the current period. All prices include VAT.',
        'The AI limit applies per calendar month. Unused credit expires at the end of the month.',
      ] },
      { h: '6. Fair use', p: [
        'Do not misuse VIS: no automated access, no circumventing limits, no unlawful or offensive content (e.g. in friend names or feedback) and no attempts to access other people\'s data.',
      ] },
      { h: '7. Availability and data', p: [
        'VIS is provided as it is. We aim for reliable operation but do not guarantee that the app is always available, error-free and secure, that errors will be fixed, or that you will reach particular results with VIS (e.g. muscle gain or weight loss). Your statutory warranty rights for paid plans remain unaffected.',
        'Keep your own backups of important data as well (Settings › Account & data › Backup file).',
      ] },
      { h: '8. Liability', p: [
        'We are liable without limitation for intent and gross negligence and for personal injury. For slight negligence we are only liable for breaches of essential obligations, limited to the typically foreseeable damage; otherwise our liability is excluded. The same applies to the consequences of decisions you make based on suggestions in the app and to third-party content (e.g. nutrition values from Open Food Facts). Mandatory statutory rights, in particular of consumers, remain unaffected.',
      ] },
      { h: '9. Termination', p: [
        'You can delete your account any time under Settings › Account & data. Cancel a running subscription in the store. For serious breaches of these terms we may suspend or delete an account.',
      ] },
      { h: '10. Changes', p: [
        'If we change these terms, we tell you in the app and ask for your agreement. Without it you can keep using the app without an account.',
      ] },
      { h: '11. Law', p: [
        `Austrian law applies, excluding the UN Convention on Contracts for the International Sale of Goods. As a consumer you keep the protection of the mandatory rules of the country you live in. Version: ${LEGAL_VERSION}.`,
      ] },
    ],
  },
  imprint: {
    title: 'Imprint',
    sections: [
      { h: 'Information under § 5 ECG and § 25 MedienG (Austria)', who: true, p: [] },
      { h: 'Content', p: ['App for training, body values and nutrition.'] },
    ],
  },
}

export const legalText = (doc: LegalDoc, lang: 'de' | 'en') => (lang === 'en' ? EN : DE)[doc]
