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
import { IntroSetup } from './IntroSetup'
import { reducedMotion } from '../anim'
import { BASICS } from '../data/foods'
import { KFC } from '../data/kfc'
import { MCDONALDS } from '../data/mcdonalds'

/**
 * Intro for new users: phones with real screens like the App Store images,
 * one feature per screen that snaps in like a short-video feed (the phone
 * swings in and lands), only short points, cut-outs of the screens floating
 * over the phones; skip at the top, "Weiter" on the last screen. Then a few
 * settings with a live preview (IntroSetup), then an optional sign-up for the cloud backup on one screen: Apple,
 * Google or e-mail (the e-mail form only opens on tap). Can be opened again
 * from Settings (event "vis-onboarding").
 */
const KEY = 'vis.onboarded'
export const onboarded = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }
export const setOnboarded = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignore */ } }
export const openOnboarding = () => window.dispatchEvent(new Event('vis-onboarding'))

export const img = (name: string) => `${import.meta.env.BASE_URL}intro/${getLang() === 'en' ? 'en' : 'de'}/${name}.webp`

export function Phone({ src, tilt = 0, className = '' }: { src: string; tilt?: number; className?: string }) {
  return (
    <div className={'ob-phone ' + className} style={{ ['--tilt' as string]: `${tilt}deg` }}>
      <div className="ob-bezel"><div className="ob-screen">
        <div className="ob-island" />
        <img src={img(src)} alt="" loading="lazy" draggable={false} />
      </div></div>
    </div>
  )
}

/** small extras that float over a phone, like the widgets: cut-outs of the real screens or drawn bits */
type Extra = 'next' | 'record' | 'weekdays' | 'photo' | 'coach' | 'recovery' | 'challenge' | 'awards'
interface Section { key: string; shot: string; shot2?: string; widgets?: boolean; extra?: Extra; eyebrow: string; title: string; points: string[]; killer?: boolean }
const sections = (): Section[] => [
  {
    key: 'train', shot: 'home', extra: 'next', eyebrow: t('Training', 'Training'),
    title: t('Dein Plan im Rhythmus', 'Your plan, in rhythm'),
    points: [t('Vorlagen anlegen und in eine Reihenfolge bringen', 'Create templates and put them in order'), t('Oben steht immer dein nächstes Workout', 'Your next workout is always on top'), t('Gewicht, Phase und Kalorien auf einen Blick', 'Weight, phase and calories at a glance')],
  },
  {
    key: 'workout', shot: 'workout', extra: 'record', eyebrow: t('Im Gym', 'At the gym'),
    title: t('Jeder Satz zählt', 'Every set counts'),
    points: [t('Gewicht und Wiederholungen tippen, abhaken', 'Tap weight and reps, check the set'), t('Pausen-Timer startet von selbst', 'The rest timer starts by itself'), t('Pokal = Rekord, Pfeil = besser als letztes Mal', 'Trophy = record, arrow = better than last time'), t('Hinweis, wann mehr Gewicht drauf kann', 'A hint when it’s time for more weight')],
  },
  {
    key: 'stats', shot: 'stats', extra: 'weekdays', eyebrow: t('Statistik', 'Stats'),
    title: t('Sieh deinen Fortschritt', 'See your progress'),
    points: [t('Wochenscore aus Training, Volumen, Fortschritt, Konstanz und Körper', 'Week score from training, volume, progress, consistency and body'), t('Rekorde und 1RM für jede Übung', 'Records and 1RM for every exercise'), t('An welchen Tagen du am meisten trainierst', 'Which days you train the most'), t('Im Dezember dein Jahresrückblick', 'Your year in review every December')],
  },
  {
    key: 'food', shot: 'food', shot2: 'ai-photo', extra: 'photo', eyebrow: t('Ernährung · KI', 'Nutrition · AI'),
    title: t('Foto machen – die KI zählt', 'Snap a photo – AI does the math'),
    points: [
      t('Foto vom Teller: Kalorien und Makros in Sekunden', 'Photo of your plate: calories and macros in seconds'),
      t('Oder schreiben: „2 Semmeln mit Schinken“', 'Or type: “2 eggs and a toast”'),
      t(`${BASICS.length + MCDONALDS.length + KFC.length} Gerichte fix drin – Basics, McDonald’s, KFC`, `${BASICS.length + MCDONALDS.length + KFC.length} foods built in – basics, McDonald’s, KFC`),
      t('Millionen Produkte per Barcode-Scan', 'Millions of products by barcode scan'),
      t('Ziel und Makros passend zu deiner Phase', 'Target and macros that match your phase'),
    ],
  },
  {
    key: 'coach', shot: 'coach', extra: 'coach', eyebrow: t('KI-Coach · Ultra', 'AI coach · Ultra'), killer: true,
    title: t('Dein Coach kennt deine Daten', 'Your coach knows your data'),
    points: [t('Kennt dein Training, Essen und Gewicht', 'Knows your training, food and weight'), t('Baut Vorlagen, trägt Essen ein, legt Rezepte an', 'Builds templates, logs food, creates recipes'), t('Ein Tipp auf „Übernehmen“ – erledigt', 'One tap on “Apply” – done')],
  },
  {
    key: 'body', shot: 'body-muscles', extra: 'recovery', eyebrow: t('Körper', 'Body'),
    title: t('Sieh, was du trainierst', 'See what you train'),
    points: [t('Heatmap: welche Muskeln du wie oft trainierst', 'Heat map: which muscles you train and how often'), t('Erholung: welcher Muskel noch Pause braucht', 'Recovery: which muscle still needs rest'), t('Gewicht mit Trendlinie und Bulk-/Cut-Phasen', 'Weight with trend line and bulk / cut phases'), t('Apple Health und Health Connect, auch Schlaf', 'Apple Health and Health Connect, sleep too')],
  },
  {
    key: 'friends', shot: 'friends', extra: 'challenge', eyebrow: t('Freunde', 'Friends'),
    title: t('Fordere deine Freunde heraus', 'Challenge your friends'),
    points: [t('Duelle um Gym-Besuche, Rekorde, Score, Wiegen oder Kalorienziel', 'Duels on gym visits, records, score, weigh-ins or calorie goal'), t('Jede Woche eine Rangliste', 'A ranking every week'), t('Freunde sehen nur Name, Bild und Summen', 'Friends only see your name, picture and totals')],
  },
  {
    key: 'awards', shot: 'profile', extra: 'awards', eyebrow: 'Achievements',
    title: t('Vom Rookie zum Shōgun', 'From rookie to Shōgun'),
    points: [t('68 Achievements mit bis zu 5 Sternen', '68 achievements with up to 5 stars'), t('Ränge, die mit dir wachsen', 'Ranks that grow with you'), t('Als Bild teilen', 'Share as an image')],
  },
  {
    key: 'widgets', shot: '', widgets: true, eyebrow: t('Widgets · iPhone', 'Widgets · iPhone'),
    title: t('VIS auf dem Homescreen', 'VIS on your home screen'),
    points: [t('Erholung, Kalorien und Trainingswoche ohne App öffnen', 'Recovery, calories and training week without opening the app'), t('Auch auf dem Sperrbildschirm', 'On the lock screen too'), t('Homescreen lange drücken › + › VIS', 'Long-press the home screen › + › VIS')],
  },
]

const Cut = ({ name, className = '' }: { name: string; className?: string }) => (
  <div className={'ob-cut ' + className}><img src={img('hl-' + name)} alt="" draggable={false} /></div>
)

/** the order of the templates: the glow walks 1 → 2 → 3 */
function OrderStrip() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reducedMotion()) return
    const id = setInterval(() => setI((v) => (v + 1) % 3), 1400)
    return () => clearInterval(id)
  }, [])
  const names = ['Upper', 'Lower', 'Upper']
  return (
    <div className="ob-order" aria-hidden="true">
      {names.map((n, k) => (
        <span key={k} className={'ob-order-i' + (k === i ? ' on' : '')}><b>{k + 1}</b>{n}{k < 2 && <i>›</i>}</span>
      ))}
    </div>
  )
}

function Weekdays() {
  const days = getLang() === 'en' ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
  const v = [11, 7, 3, 12, 6, 9, 2]
  const max = Math.max(...v)
  return (
    <div className="ob-card-x ob-wd" aria-hidden="true">
      <div className="ob-wd-head">{t('Wochentage', 'Weekdays')}<span>{t('6 Monate', '6 months')}</span></div>
      <div className="ob-wd-bars">
        {v.map((x, k) => (
          <div key={k} className="ob-wd-col">
            <div className={'ob-wd-bar' + (x === max ? ' top' : '')} style={{ ['--h' as string]: `${(x / max) * 100}%`, ['--i' as string]: k }} />
            <span>{days[k]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Extras({ kind }: { kind: Extra }) {
  switch (kind) {
    case 'next': return <div className="ob-extras"><Cut name="next" className="a" /><OrderStrip /></div>
    case 'record': return (
      <div className="ob-extras">
        <Cut name="exercise" className="a" />
        <span className="ob-tag rec"><svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" /></svg>{t('Neuer Rekord', 'New record')}</span>
      </div>
    )
    case 'weekdays': return <div className="ob-extras"><Weekdays /></div>
    case 'photo': return (
      <div className="ob-extras photo">
        <span className="ob-tag cam"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4V8Z" /><circle cx="12" cy="13" r="3.5" /></svg>{t('Foto erkannt', 'Photo recognised')}</span>
      </div>
    )
    case 'coach': return <div className="ob-extras"><Cut name="coachcard" className="a" /></div>
    case 'recovery': return (
      <div className="ob-extras">
        <Cut name="recovery" className="a tall" />
        <span className="ob-tag rest">{t('Erholung', 'Recovery')}</span>
      </div>
    )
    case 'challenge': return <div className="ob-extras"><Cut name="challenge" className="a" /></div>
    case 'awards': return <div className="ob-extras"><Cut name="ach" className="a" /></div>
  }
}

export function Onboarding({ onClose, toast }: { onClose: () => void; toast: (s: string) => void }) {
  const [step, setStep] = useState<'tour' | 'setup' | 'account'>('tour')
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
  const pages = sections().length + 1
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
  const next = () => { haptic(true); setStep('setup'); body.current?.scrollTo({ top: 0 }) }
  const toAccount = () => { setStep('account'); body.current?.scrollTo({ top: 0 }) }

  return createPortal(
    <div className="ob">
      {step === 'tour' && <div className="ob-progress" style={{ transform: `scaleX(${progress})` }} />}
      <div className="ob-top">
        <span className="ob-brand chrome-text">VIS</span>
        <button className="ob-skip" onClick={() => { haptic(); if (step === 'tour') next(); else if (step === 'setup') toAccount(); else finish() }}>
          {step === 'account' ? t('Später', 'Later') : t('Überspringen', 'Skip')}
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
              <div className="ob-scroll-hint" aria-hidden="true"><span /></div>
            </section>

            {sections().map((s, i, all) => (
              <section key={s.key} className={'ob-page ob-reveal' + (i % 2 ? ' flip' : '')}>
                <div className={'ob-sec' + (s.killer ? ' killer' : '')}>
                  <div className={'ob-sec-phone' + (s.shot2 ? ' two' : '')}>
                    {s.widgets ? <WidgetStack flip={i % 2 === 1} /> : (
                      <>
                        <Phone src={s.shot} tilt={s.shot2 ? -8 : i % 2 ? 6 : -6} className={s.shot2 ? 'back' : ''} />
                        {s.shot2 && <Phone src={s.shot2} tilt={7} className="front" />}
                      </>
                    )}
                    {s.extra && <Extras kind={s.extra} />}
                  </div>
                  <div className="ob-sec-text">
                    <div className="ob-eyebrow"><i />{s.eyebrow}</div>
                    <h2>{s.title}</h2>
                    <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
                    {i === all.length - 1 && <button className="btn btn-chrome btn-block ob-next" onClick={next}>{t('Weiter', 'Continue')}</button>}
                  </div>
                </div>
              </section>
            ))}
          </>
        ) : step === 'setup' ? (
          <IntroSetup onDone={toAccount} />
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
