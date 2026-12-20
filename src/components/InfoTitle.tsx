import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { haptic } from '../lib'

/**
 * Tappable headings in Statistik and Körper: a tap opens a small card over a
 * blurred background that explains what the section shows.
 */
const INFO: Record<string, () => [string, string]> = {
  'week-score': () => [t('Wochenscore', 'Week score'), t(
    'Bewertet deine Woche (Montag bis Sonntag) von 0 bis 99. Er setzt sich aus Training, Volumen, Fortschritt, Konstanz und Körper zusammen – verglichen mit deinen eigenen letzten Wochen, nicht mit anderen. Im Cut zählt Kraft halten mehr, im Bulk der Fortschritt.',
    'Rates your week (Monday to Sunday) from 0 to 99. It is made of training, volume, progress, consistency and body – compared with your own recent weeks, not with others. In a cut holding strength counts more, in a bulk progress does.')],
  'training-days': () => [t('Trainingstage', 'Training days'), t(
    'Jedes Kästchen ist ein Tag im gewählten Zeitraum. Je kräftiger das Grün, desto mehr Sätze hast du an dem Tag gemacht. So siehst du auf einen Blick, wie regelmäßig du trainierst.',
    'Each square is one day in the chosen range. The brighter the green, the more sets you did that day – so you see at a glance how regularly you train.')],
  'workouts-per': () => [t('Workouts pro Zeitraum', 'Workouts per period'), t(
    'Wie viele Workouts du pro Woche gemacht hast (bei langen Zeiträumen pro Monat). Tipp auf einen Balken für die genaue Zahl.',
    'How many workouts you did per week (per month for long ranges). Tap a bar for the exact number.')],
  'volume-per': () => [t('Volumen', 'Volume'), t(
    'Volumen ist Gewicht × Wiederholungen, über alle Sätze zusammengezählt – hier in Tonnen pro Woche oder Monat. Steigt es langsam über die Zeit, trainierst du mehr oder schwerer.',
    'Volume is weight × reps added up over all sets – shown here in tonnes per week or month. If it rises slowly over time, you train more or heavier.')],
  'kcal-per': () => [t('Kalorien', 'Calories'), t(
    'Wie viel du im Schnitt pro Tag gegessen hast, nur über die Tage, an denen du Essen eingetragen hast. Darunter siehst du das Kalorienziel deiner Phase zum Vergleich.',
    'How much you ate per day on average, counting only the days you logged food. Below it you see your phase’s calorie target to compare.')],
  'progress': () => [t('Fortschritt & Rekorde', 'Progress & records'), t(
    'Fortschritt: ein Satz war besser als derselbe Satz beim letzten Mal – mehr Gewicht oder mehr Wiederholungen. Rekord: dein schwerstes Gewicht oder bestes geschätztes 1RM aller Zeiten in dieser Übung. „Pro Workout“ zeigt, wie viele davon du im Schnitt pro Training schaffst.',
    'Progress: a set beat the same set last time – more weight or more reps. Record: your heaviest weight or best estimated 1RM ever for that exercise. “Per workout” is how many of them you get per session on average.')],
  'most-improved': () => [t('Am meisten verbessert', 'Most improved'), t(
    'Die Übungen mit den meisten Rekorden und Fortschritten im Zeitraum. Ein Rekord zählt doppelt. Tipp auf eine Übung für ihren ganzen Verlauf.',
    'The exercises with the most records and progress in the range. A record counts double. Tap one for its full history.')],
  'muscle-sets': () => [t('Sätze pro Muskelgruppe', 'Sets per muscle group'), t(
    'Wie viele Arbeitssätze jede Muskelgruppe im Zeitraum bekommen hat (gezählt nach dem Hauptmuskel der Übung). So erkennst du, ob ein Muskel zu kurz kommt.',
    'How many working sets each muscle group got in the range (counted by the exercise’s main muscle). It shows whether a muscle is falling behind.')],
  'splits': () => ['Splits', t(
    'Wie oft du jedes Workout (nach Name, z. B. Push, Pull, Beine) im Zeitraum gemacht hast.',
    'How often you did each workout (by name, e.g. push, pull, legs) in the range.')],
  'weekdays': () => [t('Wochentage', 'Weekdays'), t(
    'An welchen Wochentagen du am häufigsten trainierst.',
    'Which days of the week you train on most often.')],
  'longest': () => [t('Längste Workouts', 'Longest workouts'), t(
    'Deine fünf längsten Trainings im Zeitraum, gemessen von Start bis Ende. Tipp auf eins, um es zu öffnen.',
    'Your five longest sessions in the range, from start to finish. Tap one to open it.')],
  'biggest-volume': () => [t('Größtes Volumen', 'Biggest volume'), t(
    'Deine fünf Workouts mit dem meisten bewegten Gewicht (Gewicht × Wiederholungen aller Sätze) im Zeitraum.',
    'Your five workouts with the most weight moved (weight × reps of all sets) in the range.')],
  'phases': () => [t('Phasen', 'Phases'), t(
    'Alle deine Bulk-, Cut- und Erhaltungsphasen mit Score von 0 bis 99. Bewertet werden das Gewichtstempo (passt es zum Ziel der Phase?), deine Kraft und dein Fortschritt. Der Kalorien-Verlauf zeigt, welches Kalorienziel du wann hattest.',
    'All your bulk, cut and maintenance phases with a score from 0 to 99. It rates the weight pace (does it fit the phase’s goal?), your strength and your progress. The calorie history shows which calorie target you had when.')],
  'exercise-detail': () => [t('Übung im Detail', 'Exercise in detail'), t(
    'Wähl eine Übung und sieh ihre Entwicklung über deine ganze Zeit – unabhängig vom Zeitraum oben: geschätztes 1RM, schwerster Satz, meiste Wiederholungen, Volumen und Rekorde.',
    'Pick an exercise and see how it developed over all your time – independent of the range above: estimated 1RM, heaviest set, most reps, volume and records.')],
  'e1rm': () => [t('Geschätztes 1RM', 'Estimated 1RM'), t(
    'Das Gewicht, das du für genau eine Wiederholung schaffen würdest – aus deinen Sätzen geschätzt (Epley-Formel: Gewicht × (1 + Wdh / 30)). So lassen sich Sätze mit verschiedenen Wiederholungen vergleichen. Die Prozentzahl ist die Veränderung von deiner ersten bis zur letzten Einheit.',
    'The weight you could lift for exactly one rep – estimated from your sets (Epley: weight × (1 + reps / 30)). It makes sets with different reps comparable. The percentage is the change from your first to your latest session.')],
  'vol-session': () => [t('Volumen pro Einheit', 'Volume per session'), t(
    'Gewicht × Wiederholungen aller Sätze dieser Übung, pro Training.',
    'Weight × reps of all sets of this exercise, per session.')],
  'rep-records': () => [t('Rekorde nach Wiederholungen', 'Records by reps'), t(
    'Dein schwerstes Gewicht für jede Wiederholungszahl – z. B. was du für 5 oder für 10 Wiederholungen geschafft hast, mit Datum.',
    'Your heaviest weight for each rep count – e.g. what you managed for 5 or for 10 reps, with the date.')],
  'weight': () => [t('Gewicht', 'Weight'), t(
    'Dein zuletzt eingetragenes Gewicht und wie es sich in 7, 30 und 90 Tagen verändert hat. Die grüne Linie im Diagramm ist der Trend: geglättet, damit Schwankungen von Tag zu Tag (Wasser, Essen) nicht täuschen. Am besten wiegst du dich morgens, immer gleich.',
    'Your latest weight and how it changed over 7, 30 and 90 days. The green line in the chart is the trend: smoothed so day-to-day swings (water, food) don’t mislead. Best weigh yourself in the morning, always the same way.')],
  'bodycomp': () => [t('Körperfett & Muskelmasse', 'Body fat & muscle'), t(
    'Startpunkt ist deine letzte Messung (Waage oder Körperscan). Danach schätzt VIS aus deinem Gewichtstrend und deinem Training, wie sich Fett und Muskeln verändern, und zeigt eine Prognose für 12 Wochen. Es ist eine Schätzung – jede neue Messung macht sie genauer.',
    'The starting point is your last measurement (scale or body scan). From there VIS estimates from your weight trend and training how fat and muscle change, with a 12-week forecast. It is an estimate – every new measurement makes it more accurate.')],
  'phase': () => ['Phase', t(
    'Deine aktuelle Phase: Bulk (aufbauen), Cut (abnehmen) oder Erhalt, mit Kalorienziel. Passt dein Gewichtstempo nicht zur Phase, schlägt VIS eine Anpassung vor. Der Score zeigt, wie gut die Phase gerade läuft.',
    'Your current phase: bulk (gain), cut (lose) or maintain, with a calorie target. If your weight pace doesn’t fit the phase, VIS suggests an adjustment. The score shows how well the phase is going.')],
  'muscles': () => [t('Muskeln', 'Muscles'), t(
    'Die Körperkarte zeigt, welche Muskeln du im gewählten Zeitraum wie oft trainiert hast – je kräftiger das Grün, desto mehr Sätze. Unter „Erholung“ siehst du, welche Muskeln noch Pause brauchen (meist 48–72 Stunden, in den Einstellungen anpassbar). Das ist ein Richtwert, keine medizinische Messung.',
    'The body map shows which muscles you trained how much in the chosen period – the stronger the green, the more sets. Under “Recovery” you see which muscles still need rest (usually 48–72 hours, adjustable in Settings). A guide, not a medical measurement.')],
  'entries': () => [t('Einträge', 'Entries'), t(
    'Deine letzten Gewichtseinträge. Nach rechts wischen zum Löschen. Einträge aus Apple Health oder Health Connect sind als „importiert“ markiert.',
    'Your latest weight entries. Swipe right to delete. Entries from Apple Health or Health Connect are marked “imported”.')],
}

/** A heading text that opens its explanation on tap. Put it inside the h2 / eyebrow. */
export function Info({ k, children }: { k: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  if (!INFO[k]) return <>{children}</>
  return (
    <>
      <button type="button" className="info-t" onClick={() => { haptic(); setOpen(true) }} aria-haspopup="dialog">
        {children}
        <svg className="info-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </button>
      {open && <InfoPop k={k} onClose={() => setOpen(false)} />}
    </>
  )
}

function InfoPop({ k, onClose }: { k: string; onClose: () => void }) {
  const [title, text] = INFO[k]()
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return createPortal(
    <div className="info-back" onClick={onClose}>
      <div className="info-pop" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{text}</p>
        <button className="btn btn-chrome btn-block" autoFocus onClick={onClose}>{t('Verstanden', 'Got it')}</button>
      </div>
    </div>,
    document.body,
  )
}
