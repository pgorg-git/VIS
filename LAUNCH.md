# Launch-Checkliste

Alles, was erst beim Launch nötig ist. Hak ab, was erledigt ist (`[x]`).
Wenn du Claude schreibst, dass du launchst, geht Claude diese Liste mit dir durch.

## Apple (App Store Connect / Developer Portal)

- [ ] Apple Developer Program beitreten (99 €/Jahr).
- [ ] App-ID `com.vis.fitness` anlegen, dazu die Fähigkeiten aktivieren:
  - Sign in with Apple
  - HealthKit
  - App Groups (`group.com.vis.fitness`, auch für das Widget `com.vis.fitness.RestWidget`)
  - Push Notifications
- [ ] In Xcode unter Signing & Capabilities das Team wählen, einmal bauen und auf dem iPhone testen. Den Swift-Code hat bisher noch niemand kompiliert, Fehler bitte an Claude schicken:
  - Apple-Login
  - Google-Login
  - Textgröße
  - Widgets
- [ ] Sign in with Apple in Supabase einschalten: Authentication → Providers → Apple, Client ID `com.vis.fitness`. Für Apple-Login im Web zusätzlich eine Services-ID und einen Schlüssel (.p8) anlegen und dort eintragen.
- [ ] Mit Claude die Apple-Anmeldung beim Löschen des Kontos bei Apple widerrufen lassen. Das verlangt Apple (Richtlinie 5.1.1(v)) und braucht den .p8-Schlüssel.
- [ ] App Store Connect → Accessibility Nutrition Labels:
  - Dark Interface: ja
  - Reduced Motion: ja
  - Larger Text: ja
  - VoiceOver: erst, nachdem du es selbst auf dem iPhone durchgetestet hast
- [ ] App Privacy („Datenschutz-Etiketten“) ausfüllen: Gesundheit/Fitness, E-Mail, Name, Fotos (nur zur Analyse, nicht gespeichert), KI-Verarbeitung über Anthropic.
- [ ] Screenshots und Texte aus `appstore/` hochladen.

## Google Play

- [ ] Google Play Console Konto (25 € einmalig).
- [ ] Mit Claude Google- und Apple-Login für die Android-App nativ einbauen. In der Android-App sind die Knöpfe bis dahin ausgeblendet, weil Google Logins in App-Webansichten blockiert.
- [ ] Data-Safety-Formular ausfüllen (gleiche Daten wie bei Apple).
- [ ] Health-Connect-Berechtigungen begründen, falls genutzt.

## Google-Login (Google Cloud Console, gratis)

Geht schon vor dem Launch, wenn du Google-Login im Web willst.
- [ ] OAuth-Client-ID vom Typ „Web“ anlegen. Redirect-URI: `https://ozqfysoucrowkrjapmmn.supabase.co/auth/v1/callback`
- [ ] Client-ID und Secret in Supabase unter Authentication → Providers → Google eintragen.
- [ ] OAuth-Zustimmungsbildschirm veröffentlichen (App-Name VIS, Datenschutz-Link).

## Supabase

- [ ] SMTP auf Resend umstellen (Authentication → SMTP Settings): Host `smtp.resend.com`, Port 465, User `resend`, Passwort = Resend-API-Key. Ohne das gehen nur wenige Mails pro Stunde raus.
- [ ] Redirect URLs (Authentication → URL Configuration): `https://pgorg-git.github.io/VIS/` und `com.vis.fitness://login-callback`
- [ ] Mindestlänge für Passwörter auf 8 setzen (Authentication → Providers → Email).
- [ ] Bei Pro-Plan: „Leaked Password Protection“ einschalten.
- [ ] Nach einem Upgrade das Speicher-Limit anpassen lassen (`app_private.storage_limits.limit_bytes`, macht Claude).

## Recht und Steuern

Keine Rechtsberatung. Einmal von einem Anwalt (österreichisches Recht) prüfen lassen.
- [ ] Verträge zur Auftragsverarbeitung (AVV/DPA) wirklich abschließen mit Supabase, Anthropic und Resend. Die Datenschutzerklärung sagt, dass sie bestehen.
- [ ] Gewerbe anmelden (IT-Dienstleistung, freies Gewerbe), Umsatz- und Einkommensteuer klären (WKO oder Steuerberater).
- [ ] Nutzungsbedingungen prüfen lassen: Haftungsklausel (leichte Fahrlässigkeit) und Gewährleistung bei Abos.
- [ ] Einwilligung für Gesundheitsdaten prüfen lassen: Widerruf nur durch Konto löschen (noyb-Beschwerde gegen Fitbit).
- [ ] Fast-Food-Nährwerte (McDonald's, Burger King, KFC): Quelle nennen, keine Logos verwenden, löschen, falls sich eine Firma meldet.
- [ ] Impressum und Kontakt-E-Mail aktuell halten.
- [ ] Barrierefreiheit: Als Kleinstunternehmen (unter 10 Personen und höchstens 2 Mio. € Umsatz) bist du vom BaFG ausgenommen. Das BGStG gilt trotzdem. Wächst die Firma darüber hinaus, neu prüfen.
