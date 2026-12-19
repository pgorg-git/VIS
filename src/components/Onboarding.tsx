import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getLang, t } from '../i18n'
import { haptic } from '../lib'
import { openPaywall, usePlan } from './AiCredit'
import * as cloud from '../cloud'
import { CloudCard, SocialButtons } from './CloudCard'
import { openLegal } from './Legal'
import { Aurora } from './ui'
import { WidgetStack } from './WidgetPreview'

/**
 * Intro for new users: phones with real screens like the App Store images,
 * one feature per screen that snaps in like a short-video feed (the phone
 * swings in and lands), skip at the top, "Weiter" on the last screen.
 * After that an optional sign-up for the cloud backup on one screen: Apple,
 * Google or e-mail (the e-mail form only opens on tap). Can be opened again
 * from Settings (event "vis-onboarding").
 */
const KEY = 'vis.onboarded'
export const onboarded = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }
export const setOnboarded = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
export const openOnboarding = () => window.dispatchEvent(new Event('vis-onboarding'))

const img = (name: string) => `${import.meta.env.BASE_URL}intro/${getLang() === 'en' ? 'en' : 'de'}/${name}.webp`

function Phone({ src, tilt = 0, className = '' }: { src: string; tilt?: number; className?: string }) {
  return (
    <div className={'ob-phone ' + className} style={{ ['--tilt' as string]: `${tilt}deg` }}>
      <div className="ob-bezel"><div className="ob-screen">
        <div className="ob-island" />
        <img src={img(src)} alt="" loading="lazy" draggable={false} />
      </div></div>
    </div>
  )
}

interface Section { key: string; shot: string; widgets?: boolean; eyebrow: string; title: string; text: string; points: string[]; killer?: boolean }
const sections = (): Section[] => [
  {
    key: 'train', shot: 'home', eyebrow: t('Training', 'Training'),
    title: t('Dein Plan im Rhythmus', 'Your plan, in rhythm'),
    text: t('Leg Vorlagen an, bring sie in eine Reihenfolge – auf der Trainingsseite steht immer nur das nächste Workout.', 'Create templates and put them in order – the training page always shows just the next workout.'),
    points: [t('Gewicht, Phase, Kalorien und Wochenscore in einer Box', 'Weight, phase, calories and week score in one box'), t('Vorlagen per Drag & Drop', 'Templates with drag & drop'), t('„Schlau sortieren“ aus deinem Verlauf', '“Sort smartly” from your history')],
  },
  {
    key: 'workout', shot: 'workout', eyebrow: t('Im Gym', 'At the gym'),
    title: t('Jeder Satz zählt', 'Every set counts'),
    text: t('Gewicht und Wiederholungen tippen, abhaken, Pause läuft. Der Pokal zeigt Rekorde, der Pfeil Fortschritt gegenüber dem letzten Mal.', 'Tap weight and reps, check the set, the rest timer runs. The trophy marks records, the arrow progress over last time.'),
    points: [t('Pausen-Timer mit Mitteilung', 'Rest timer with notification'), t('Scheibenrechner bei Langhantel-Übungen', 'Plate calculator for barbell lifts'), t('Aufwärmsätze mit einem Tipp', 'Warm-up sets with one tap'), t('Dezenter Tipp, wann mehr Gewicht dran ist', 'A subtle hint when it’s time for more weight')],
  },
  {
    key: 'stats', shot: 'stats', eyebrow: t('Statistik', 'Stats'),
    title: t('Sieh deinen Fortschritt', 'See your progress'),
    text: t('Wochenscore aus Training, Volumen, Fortschritt, Konstanz und Körper – mit Verlauf und Diagrammen für jede Übung.', 'Week score from training, volume, progress, consistency and body – with history and charts for every exercise.'),
    points: [t('Rekorde und 1RM pro Übung', 'Records and 1RM per exercise'), t('Volumen und Sätze pro Woche', 'Volume and sets per week'), t('Dezenter Hinweis, wenn eine Deload-Woche guttut', 'A subtle hint when a deload week would help'), t('Im Dezember dein Jahresrückblick', 'Your year in review every December')],
  },
  {
    key: 'food', shot: 'food', eyebrow: t('Ernährung', 'Nutrition'),
    title: t('Kalorien ohne Stress', 'Calories made easy'),
    text: t('Barcode scannen, suchen, Favoriten und eigene Rezepte. Ziel und Makros kommen aus deiner Phase – die Tagesbox oben lässt sich zur Seite wischen: Ring, Makro-Ringe, Zahlen und die letzten 7 Tage.', 'Scan barcodes, search, favourites and your own recipes. Target and macros come from your phase – swipe the day box sideways: ring, macro rings, numbers and the last 7 days.'),
    points: [t('Ziel erreicht? Die Box leuchtet grün', 'Target reached? The box glows green'), t('Millionen Produkte per Barcode', 'Millions of products by barcode'), t('Menge vom letzten Mal wird vorgeschlagen', 'Last amount is suggested'), t('Ess-Streak ab 70 % deines Ziels', 'Eating streak from 70 % of your target'), t('Wöchentlicher Kalorien-Check-in (ab Solo)', 'Weekly calorie check-in (from Solo)')],
  },
  {
    key: 'ai', shot: 'ai-food', eyebrow: t('KI', 'AI'),
    title: t('Foto oder Text – die KI zählt', 'Photo or text – AI does the math'),
    text: t('Teller fotografieren oder „2 Eier und ein Toast“ schreiben: Lebensmittel, Mengen und Makros stehen sofort drin.', 'Snap your plate or write “2 eggs and a toast”: foods, amounts and macros are filled in right away.'),
    points: [t('Nährwerttabelle abfotografieren', 'Photograph nutrition labels'), t('Vorschläge für die restlichen Makros', 'Ideas for the remaining macros')],
  },
  {
    key: 'coach', shot: 'coach', eyebrow: t('KI-Coach · Ultra', 'AI coach · Ultra'), killer: true,
    title: t('Dein Coach kennt deine Daten', 'Your coach knows your data'),
    text: t('Frag nach deiner Woche, lass dir Pläne bauen, Essen eintragen oder Rezepte anlegen – der Coach erledigt es mit einem Tipp.', 'Ask about your week, have plans built, food logged or recipes created – the coach does it with one tap.'),
    points: [t('Vorlagen, Übungen, Rezepte anlegen', 'Creates templates, exercises, recipes'), t('Gewicht und Phase eintragen', 'Logs weight and phase')],
  },
  {
    key: 'body', shot: 'body-muscles', eyebrow: t('Körper', 'Body'),
    title: t('Sieh, was du trainierst', 'See what you train'),
    text: t('Gewicht mit Bulk- und Cut-Phasen, Körpermaße und eine Heatmap, die jeden Muskel zeigt – auch die, die du liegen lässt.', 'Weight with bulk and cut phases, measurements and a heat map that shows every muscle – including the ones you skip.'),
    points: [t('Gewichts-Trendlinie ohne Tagesschwankungen', 'Weight trend line without daily swings'), t('Phasenplaner mit KI', 'Phase planner with AI'), t('Heatmap vorne und hinten – mit Erholung: welcher Muskel noch Pause braucht', 'Heat map front and back – with recovery: which muscle still needs rest'), t('Apple Health und Health Connect, auch Schlaf', 'Apple Health and Health Connect, sleep too')],
  },
  {
    key: 'friends', shot: 'friends', eyebrow: t('Freunde', 'Friends'),
    title: t('Fordere deine Freunde heraus', 'Challenge your friends'),
    text: t('Im Profil oben das Freunde-Symbol: Code teilen, Anfragen annehmen und eine Woche oder einen Monat gegeneinander antreten – wer gewinnt, sieht man live.', 'The friends icon at the top of your profile: share your code, accept requests and go head to head for a week or a month – the score updates live.'),
    points: [t('Gym-Besuche, Rekorde, Fortschritt oder Score', 'Gym visits, records, progress or score'), t('Wöchentliche Rangliste mit Ess-Streak', 'Weekly ranking with eating streak'), t('Nur dein Name und deine Summen – nie deine E-Mail', 'Only your name and totals – never your e-mail')],
  },
  {
    key: 'awards', shot: 'profile', eyebrow: 'Achievements',
    title: t('Vom Rookie zum Shōgun', 'From rookie to Shōgun'),
    text: t('68 Achievements mit Sternen – ernste und welche zum Schmunzeln – und Ränge, die mit dir wachsen.', '68 achievements with stars – serious ones and some just for fun – and ranks that grow with you.'),
    points: [t('Feste Gewichtsziele für jede Muskelgruppe', 'Fixed weight goals for every muscle group'), t('Ehrenhalle im Profil', 'Hall of fame in your profile'), t('Teilen als Bild', 'Share as an image')],
  },
  {
    key: 'widgets', shot: '', widgets: true, eyebrow: t('Widgets · iPhone', 'Widgets · iPhone'),
    title: t('VIS auf dem Homescreen', 'VIS on your home screen'),
    text: t('Sieh auf einen Blick, welche Muskeln noch Pause brauchen, wie viele Kalorien übrig sind und wie deine Trainingswoche läuft – ohne die App zu öffnen.', 'See at a glance which muscles still need rest, how many calories are left and how your training week is going – without opening the app.'),
    points: [t('Erholungs-Karte, die sich stündlich aktualisiert', 'Recovery map that updates every hour'), t('Ernährung heute und Training diese Woche', 'Nutrition today and training this week'), t('Auch auf dem Sperrbildschirm', 'On the lock screen too'), t('Homescreen lange drücken › + › VIS', 'Long-press the home screen › + › VIS')],
  },
  {
    key: 'look', shot: 'look', eyebrow: t('Darstellung', 'Appearance'),
    title: t('Hell, dunkel, dein Icon', 'Light, dark, your icon'),
    text: t('VIS gibt es dunkel und hell. Ab Solo wählst du dein App-Icon: Ozean, Violett, Rosé, Glut, Gold, Graphit, Smaragd, Noir, Chrome und mehr.', 'VIS comes in dark and light. From Solo up you pick your app icon: ocean, violet, rosé, ember, gold, graphite, emerald, noir, chrome and more.'),
    points: [t('Einstellungen › Darstellung', 'Settings › Appearance'), t('Alles Zusätzliche einzeln abschaltbar', 'Every extra can be switched off')],
  },
]

export function Onboarding({ onClose, toast }: { onClose: () => void; toast: (s: string) => void }) {
  const [step, setStep] = useState<'tour' | 'account'>('tour')
  const body = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)

  const [page, setPage] = useState(0)
  // each page plays its entrance whenever it snaps in, and resets once it is gone
  useEffect(() => {
    if (step !== 'tour') return
    const els = [...(body.current?.querySelectorAll('.ob-reveal') ?? [])]
    const io = new IntersectionObserver((list) => {
      for (const e of list) {
        if (e.intersectionRatio >= 0.6) e.target.classList.add('in')
        else if (e.intersectionRatio < 0.05) e.target.classList.remove('in')
      }
    }, { root: body.current, threshold: [0, 0.05, 0.6] })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [step])

  const onScroll = () => {
    const el = body.current
    if (!el) return
    setProgress(Math.min(1, el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)))
    const p = Math.round(el.scrollTop / Math.max(1, el.clientHeight))
    if (p !== page) { setPage(p); haptic() }
  }
  const pages = sections().length + 2
  // only the first time: afterwards the plans page, where Free is a real choice
  const [first] = useState(() => !onboarded())
  const plan = usePlan()
  const finish = () => {
    setOnboarded()
    onClose()
    if (first && !(plan?.plan && plan.active)) setTimeout(() => openPaywall('intro'), 250)
  }
  // account step: signed in already (e.g. back from Apple / Google)? then show the account card
  const [signedIn, setSignedIn] = useState(false)
  const [mail, setMail] = useState(false)
  const [authErr, setAuthErr] = useState<string | null>(null)
  useEffect(() => {
    if (!cloud.supabase) return
    cloud.getSession().then((s) => setSignedIn(!!s))
    const { data } = cloud.supabase.auth.onAuthStateChange((_e, s) => setSignedIn(!!s))
    return () => data.subscription.unsubscribe()
  }, [])
  const next = () => { haptic(true); setStep('account'); body.current?.scrollTo({ top: 0 }) }

  return createPortal(
    <div className="ob">
      {step === 'tour' && <div className="ob-progress" style={{ transform: `scaleX(${progress})` }} />}
      <div className="ob-top">
        <span className="ob-brand chrome-text">VIS</span>
        <button className="ob-skip" onClick={() => { haptic(); if (step === 'tour') next(); else finish() }}>
          {step === 'tour' ? t('Überspringen', 'Skip') : t('Später', 'Later')}
        </button>
      </div>
      {step === 'tour' && (
        <div className="ob-dots" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => <i key={i} className={i === page ? 'on' : ''} />)}
        </div>
      )}
      <div className={'ob-body' + (step === 'tour' ? ' snap' : '')} ref={body} onScroll={onScroll} key={step}>
        {step === 'tour' ? (
          <>
            <section className="ob-page ob-hero aurora-host open">
              <Aurora soft className="ob-aurora" />
              <div className="ob-hero-phones">
                <Phone src="workout" tilt={-12} className="ob-side left" />
                <Phone src="home" className="ob-main" />
                <Phone src="coach" tilt={12} className="ob-side right" />
              </div>
              <h1 className="ob-hero-title"><span className="chrome-text">{t('Training. Ernährung.', 'Training. Nutrition.')}</span><br /><span className="ob-em">{t('Mit KI.', 'Powered by AI.')}</span></h1>
              <p className="ob-hero-text">{t('Willkommen bei VIS. Wisch nach oben – in einer Minute kennst du alles.', 'Welcome to VIS. Swipe up – in a minute you know it all.')}</p>
              <div className="ob-scroll-hint" aria-hidden="true"><span /></div>
            </section>

            {sections().map((s, i) => (
              <section key={s.key} className={'ob-page ob-reveal' + (i % 2 ? ' flip' : '')}>
                <div className={'ob-sec' + (s.killer ? ' killer' : '')}>
                  <div className="ob-sec-phone">{s.widgets ? <WidgetStack flip={i % 2 === 1} /> : <Phone src={s.shot} tilt={i % 2 ? 6 : -6} />}</div>
                  <div className="ob-sec-text">
                    <div className="ob-eyebrow"><i />{s.eyebrow}</div>
                    <h2>{s.title}</h2>
                    <p>{s.text}</p>
                    <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
                  </div>
                </div>
              </section>
            ))}

            <section className="ob-page ob-end ob-reveal">
              <h2 className="chrome-text">{t('Bereit?', 'Ready?')}</h2>
              <p>{t('Die Einführung findest du jederzeit wieder unter Profil › Einstellungen – dort lässt sich auch alles Zusätzliche einzeln ausschalten.', 'You can open this intro again any time under Profile › Settings – where every extra can be switched off, too.')}</p>
              <button className="btn btn-chrome btn-block ob-next" onClick={next}>{t('Weiter', 'Continue')}</button>
            </section>
          </>
        ) : (
          <section className={'ob-account' + (mail || signedIn ? '' : ' one')}>
            <div className="ob-account-head">
              <div className="ob-cloud" aria-hidden="true">
                <svg viewBox="0 0 120 80"><path className="ob-cloud-line" d="M34 66h56a18 18 0 0 0 2-35.9A26 26 0 0 0 42.5 24 20 20 0 0 0 34 66Z" /><path className="ob-cloud-arrow" d="M60 56V36M51 44l9-9 9 9" /></svg>
              </div>
              <h2 className="chrome-text">{t('Sichere deine Fortschritte', 'Keep your progress safe')}</h2>
              {!(mail || signedIn) && (
                <>
                <p className="ob-account-text">{t('Mit einem kostenlosen Konto sichert VIS alles automatisch in der Cloud: Trainings, Essen, Gewicht und Rekorde. Neues Handy oder zweites Gerät? Einfach anmelden – alles ist wieder da.', 'With a free account VIS backs up everything to the cloud automatically: workouts, food, weight and records. New phone or a second device? Just sign in – everything is back.')}</p>
                <div className="ob-perks">
                  <span>☁︎ {t('Automatisches Backup', 'Automatic backup')}</span>
                  <span>⇄ {t('Mehrere Geräte', 'Several devices')}</span>
                  <span>✦ {t('Für KI-Funktionen nötig', 'Needed for AI features')}</span>
                </div>
                </>
              )}
            </div>
            {signedIn || mail ? (
              <>
                <div className="ob-card"><CloudCard toast={toast} social={false} /></div>
                {signedIn
                  ? <button className="btn btn-chrome btn-block" style={{ marginTop: 16 }} onClick={finish}>{t('Los geht’s', 'Let’s go')}</button>
                  : <button className="link ob-back" onClick={() => setMail(false)}>{t('‹ Andere Anmeldung wählen', '‹ Choose another sign-in')}</button>}
              </>
            ) : (
              <div className="ob-auth">
                {cloud.cloudConfigured && <SocialButtons onError={setAuthErr} onEmail={() => { haptic(); setMail(true) }} />}
                {authErr && <p className="ob-err">{authErr}</p>}
                <p className="ob-fine">
                  {t('Mit „Weiter“ akzeptierst du die ', 'By continuing you accept the ')}
                  <button className="link" onClick={() => openLegal('terms')}>{t('Nutzungsbedingungen', 'Terms of Use')}</button>
                  {t(' und bestätigst, die ', ' and confirm you have read the ')}
                  <button className="link" onClick={() => openLegal('privacy')}>{t('Datenschutzerklärung', 'Privacy Policy')}</button>
                  {t(' gelesen zu haben.', '.')}
                </p>
                <button className="link ob-skip-link" onClick={finish}>{t('Ohne Konto weiter', 'Continue without an account')}</button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>,
    document.body,
  )
}
