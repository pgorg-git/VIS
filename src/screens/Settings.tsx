import { cleanSnapshot, readJsonFile } from '../sanitize'
import { useEffect, useRef, useState } from 'react'
import { openLegal } from '../components/Legal'
import { VERSE_COUNT } from '../verses'
import { HealthCard } from '../components/HealthCard'
import { openOnboarding } from '../components/Onboarding'
import { AiCreditCard } from '../components/AiCreditCard'
import { CloudCard } from '../components/CloudCard'
import { behind, useSyncStatus } from '../cloud'
import { FeedbackCard } from '../components/FeedbackCard'
import { enablePush, pushActive, pushSupported } from '../push'
import { clock, haptic, localIso } from '../lib'
import { APP_ICONS, applyAppIcon, iconSrc, nativeIcons, type AppIconId } from '../appIcons'
import { openPaywall, usePlan } from '../components/AiCredit'
import { Icon } from '../components/ui'
import { useNav } from '../nav'
import { useStore } from '../store'
import { isNativeIOS } from '../native'
import { applyTheme } from '../theme'
import { normalizeSnapshot, snapshotOf, type Snapshot } from '../db'
import { t, type Lang } from '../i18n'

type Section = 'account' | 'options' | 'look' | 'health' | 'help'

export function Settings({ toast }: { toast: (t: string) => void }) {
  const store = useStore()
  const nav = useNav()
  const file = useRef<HTMLInputElement>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')
  const [lastBackup, setLastBackup] = useState(() => { try { return localStorage.getItem('vis.lastBackup') } catch { return null } })

  const [pushOn, setPushOn] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted) }, [])
  useEffect(() => { pushActive().then(setPushOn) }, [])

  const exportBackup = () => {
    const snap: Snapshot = snapshotOf(store)
    const blob = new Blob([JSON.stringify({ app: 'vis', version: 1, exportedAt: localIso(), ...snap })], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `vis-backup-${localIso().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    const now = localIso()
    try { localStorage.setItem('vis.lastBackup', now) } catch { /* ignore */ }
    setLastBackup(now)
  }

  const importBackup = async (f: File) => {
    try {
      // checked field by field: a backup file can come from anywhere
      const data = cleanSnapshot(await readJsonFile(f))
      await store.importSnapshot(normalizeSnapshot(data, store.settings))
      toast(t('Sicherung wiederhergestellt', 'Backup restored'))
    } catch (e) {
      toast(t('Import fehlgeschlagen: ', 'Import failed: ') + (e as Error).message)
    }
  }

  const askNotify = async () => {
    setPushBusy(true)
    try {
      const r = await enablePush()
      if (typeof Notification !== 'undefined') setPerm(Notification.permission)
      if (r === 'ok') { setPushOn(true); toast(t('Push bei Pausenende aktiviert', 'Rest-end push turned on')) }
      else if (r === 'login') toast(t('Bitte zuerst unten bei Cloud anmelden', 'Please sign in to Cloud below first'))
      else if (r === 'denied') toast(t('Mitteilungen wurden nicht erlaubt', 'Notifications were not allowed'))
      else toast(t('Push wird hier nicht unterstützt', 'Push is not supported here'))
    } catch (e) {
      toast(t('Push-Fehler: ', 'Push error: ') + (e as Error).message)
    } finally {
      setPushBusy(false)
    }
  }

  const rest = store.settings.restSec
  const setRest = (d: number) => store.saveSettings({ ...store.settings, restSec: Math.max(30, Math.min(600, rest + d)) })
  const lang = store.settings.lang ?? 'de'
  // reopened after the theme reload (App): start in Darstellung
  const [sec, setSec] = useState<Section | null>(() => { try { return sessionStorage.getItem('vis.reopen') === 'settings:look' ? 'look' : null } catch { return null } })
  useEffect(() => { try { sessionStorage.removeItem('vis.reopen') } catch { /* ignore */ } }, [])
  const plan = usePlan()
  const paid = !!(plan?.plan && plan.active)
  const setTheme = async (th: 'dark' | 'light') => {
    if ((store.settings.theme ?? 'dark') === th) return
    await store.saveSettings({ ...store.settings, theme: th })
    // iPhone home-screen app: iOS only takes the status bar colour (next to the Dynamic
    // Island) when the page loads, so reload once – index.html sets it from the theme
    if ((navigator as Navigator & { standalone?: boolean }).standalone === true) {
      applyTheme(th)
      try { sessionStorage.setItem('vis.reopen', 'settings:look') } catch { /* ignore */ }
      setTimeout(() => location.reload(), 150)
    }
  }
  const setLanguage = (l: Lang) => { if (l !== lang) store.saveSettings({ ...store.settings, lang: l }) }

  const sync = useSyncStatus()
  const late = behind(sync)
  // five general groups instead of nine small tabs
  const SECTIONS: { key: Section; title: string; sub: string; icon: React.JSX.Element }[] = [
    { key: 'account', title: t('Konto & Daten', 'Account & data'), sub: late ? t('Backup nicht aktuell – wird nachgeholt', 'Backup not up to date – will catch up') : t('Anmeldung, Backup, KI-Guthaben', 'Sign-in, backup, AI credit'), icon: <path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18Z" /> },
    { key: 'options', title: t('Optionen', 'Options'), sub: t('Training, Ernährung, Körper', 'Training, nutrition, body'), icon: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M14 4.5v5M8 14.5v5" /> },
    { key: 'look', title: t('Darstellung', 'Appearance'), sub: isNativeIOS() ? t('Sprache, hell oder dunkel, Tab-Leiste, App-Icon', 'Language, light or dark, tab bar, app icon') : t('Sprache, hell oder dunkel, App-Icon', 'Language, light or dark, app icon'), icon: <path d="M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM8 8l4 9 4-9" /> },
    { key: 'health', title: t('Gesundheits-Apps', 'Health apps'), sub: t('Apple Health, Health Connect', 'Apple Health, Health Connect'), icon: <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z" /> },
    { key: 'help', title: t('Hilfe & Info', 'Help & info'), sub: t('Einführung, Feedback, Rechtliches', 'Intro, feedback, legal'), icon: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01" /> },
  ]
  const cur = SECTIONS.find((x) => x.key === sec)
  const open = (k: Section) => { haptic(); setSec(k); window.scrollTo(0, 0); document.querySelector('.screen')?.scrollTo(0, 0) }

  return (
    <div className="screen no-tabs">
      <div className="wo-head">
        <button className="icon-btn" onClick={() => (sec ? setSec(null) : nav.pop())} aria-label={t('Zurück', 'Back')}><Icon.back /></button>
        <div className="grow"><div className="name">{cur ? cur.title : t('Einstellungen', 'Settings')}</div></div>
      </div>
      <div style={{ height: 18 }} />

      {!sec && (
        <>
          {/* the guide, on top and highlighted so it is easy to find */}
          <button className="set-guide" onClick={() => { haptic(); openOnboarding() }}>
            <span className="set-guide-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5ZM12 6v13.5" /></svg>
            </span>
            <span className="grow">
              <b>{t('Anleitung', 'Guide')}</b>
              <small>{t('Alle Funktionen von VIS kurz erklärt', 'Every VIS feature, briefly explained')}</small>
            </span>
            <Icon.chevron />
          </button>
          {late && <SyncBanner online={sync.online} full={sync.full} onOpen={() => open('account')} />}
          <div className="card set-menu">
            {SECTIONS.map((x) => (
              <button key={x.key} onClick={() => open(x.key)}>
                <span className="set-ico">
                  {x.key === 'look'
                    ? <img src={iconSrc(store.settings.appIcon ?? 'default', true)} alt="" />
                    : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{x.icon}</svg>}
                </span>
                <span className="grow">{x.title}<small className={x.key === 'account' && late ? 'sync-late' : undefined}>{x.sub}</small></span>
                {x.key === 'account' && late && <span className="sync-dot" data-on="0" aria-label={t('Backup nicht aktuell', 'Backup not up to date')} />}
                <Icon.chevron />
              </button>
            ))}
          </div>
          <p className="faint num" style={{ fontSize: 12, textAlign: 'center', marginTop: 28 }}>
            VIS · Version {__VERSION__} · {__BUILD__} UTC
          </p>
        </>
      )}

      {sec === 'look' && (
        <>
          <div className="section-title" style={{ marginTop: 0 }}><h2>{t('Sprache', 'Language')}</h2></div>
          <div className="card">
            <div className="segmented">
              <button className={lang === 'de' ? 'on' : ''} onClick={() => setLanguage('de')}>Deutsch</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLanguage('en')}>English</button>
            </div>
          </div>
          <div className="section-title"><h2>{t('Modus', 'Mode')}</h2></div>
          <div className="card">
            <div className="segmented">
              <button className={store.settings.theme !== 'light' ? 'on' : ''} onClick={() => setTheme('dark')}>{t('Dunkel', 'Dark')}</button>
              <button className={store.settings.theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>{t('Hell', 'Light')}</button>
            </div>
          </div>
          {isNativeIOS() && (
            <>
              <div className="section-title"><h2>{t('Tab-Leiste', 'Tab bar')}</h2></div>
              <div className="card">
                <div className="segmented">
                  <button className={store.settings.tabBar !== 'web' ? 'on' : ''} onClick={() => store.saveSettings({ ...store.settings, tabBar: 'native' })}>{t('iOS (Liquid Glass)', 'iOS (Liquid Glass)')}</button>
                  <button className={store.settings.tabBar === 'web' ? 'on' : ''} onClick={() => store.saveSettings({ ...store.settings, tabBar: 'web' })}>VIS</button>
                </div>
                <div className="faint" style={{ fontSize: 13, marginTop: 8 }}>{t('Die iOS-Leiste gibt es ab iOS 26, davor ist immer die VIS-Leiste aktiv.', 'The iOS bar needs iOS 26; before that the VIS bar is always used.')}</div>
              </div>
            </>
          )}
          <div className="section-title"><h2>{t('App-Icon', 'App icon')}</h2>{!paid && <span className="set-pro">Solo</span>}</div>
          <IconPicker toast={toast} />
        </>
      )}

      {sec === 'health' && <HealthCard />}

      {sec === 'options' && (
        <>
          <div className="section-title" style={{ marginTop: 0 }}><h2>Training</h2></div>
          <div className="faint set-group-sub">{t('Pause', 'Rest')}</div>
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1 }}>{t('Pausenzeit', 'Rest time')}<div className="faint" style={{ fontSize: 13 }}>{t('startet nach jedem bestätigten Satz', 'starts after every confirmed set')}</div></div>
            <button className="icon-btn" onClick={() => setRest(-15)}>−</button>
            <span className="num" style={{ fontWeight: 700, fontSize: 18, minWidth: 52, textAlign: 'center' }}>{clock(rest)}</span>
            <button className="icon-btn" onClick={() => setRest(15)}>+</button>
          </div>
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1 }}>
              {t('Push bei Pausenende', 'Push when rest ends')}
              <div className="faint" style={{ fontSize: 13 }}>
                {pushOn
                  ? t('Aktiv – kommt auch bei gesperrtem Handy', 'On – arrives even when the phone is locked')
                  : perm === 'denied'
                    ? t('In den iOS-Einstellungen blockiert (Mitteilungen → VIS)', 'Blocked in iOS Settings (Notifications → VIS)')
                    : !pushSupported()
                      ? t('Nur in der App vom Home-Bildschirm (iOS 16.4+)', 'Only in the app from the Home Screen (iOS 16.4+)')
                      : t('Braucht Cloud-Anmeldung (Konto & Cloud)', 'Needs Cloud sign-in (Account & cloud)')}
              </div>
            </div>
            {!pushOn && perm !== 'denied' && pushSupported() && (
              <button className="btn btn-ghost btn-sm" disabled={pushBusy} onClick={askNotify}>{t('Erlauben', 'Allow')}</button>
            )}
            {pushOn && <span className="sync-dot" data-on="1" />}
          </div>

          <div className="faint set-group-sub">{t('Im Workout', 'During the workout')}</div>
          <Toggle label={t('Progressions-Tipps', 'Progression hints')} sub={t('Kleiner Hinweis, wann mehr Gewicht dran ist (+5 kg, Kurzhantel +2 kg)', 'Small hint when it’s time for more weight (+5 kg, dumbbells +2 kg)')}
            on={store.settings.progressHints !== false} set={(v) => store.saveSettings({ ...store.settings, progressHints: v })} />
          <Toggle label={t('Volumen live', 'Live volume')} sub={t('Bewegtes Gewicht oben im laufenden Workout', 'Weight moved, shown at the top of the running workout')}
            on={store.settings.liveVolume !== false} set={(v) => store.saveSettings({ ...store.settings, liveVolume: v })} />
          <Toggle label={t('RIR erfassen', 'Track RIR')} sub={t('Wie viele Wiederholungen noch drin gewesen wären – für Fortgeschrittene', 'How many reps you had left – for advanced lifters')}
            on={!!store.settings.rir} set={(v) => store.saveSettings({ ...store.settings, rir: v })} />
          <Toggle label={t('Bibelvers', 'Bible verse')} sub={t(`Ein zufälliger Vers dezent über der ersten Übung – ${VERSE_COUNT} Verse`, `A random verse shown quietly above the first exercise – ${VERSE_COUNT} verses`)}
            on={!!store.settings.verse} set={(v) => store.saveSettings({ ...store.settings, verse: v })} />
        
          <div className="faint set-group-sub">{t('Erholung', 'Recovery')}</div>
          <div className="card">
            <div className="segmented" role="group" aria-label={t('Wie schnell du regenerierst', 'How fast you recover')}>
              {(['fast', 'normal', 'slow'] as const).map((k) => (
                <button key={k} className={(store.settings.recoverySpeed ?? 'normal') === k ? 'on' : ''} onClick={() => store.saveSettings({ ...store.settings, recoverySpeed: k })}>
                  {k === 'fast' ? t('Schneller', 'Faster') : k === 'slow' ? t('Langsamer', 'Slower') : 'Standard'}
                </button>
              ))}
            </div>
            <div className="faint" style={{ fontSize: 13, marginTop: 8 }}>
              {(store.settings.recoverySpeed ?? 'normal') === 'fast'
                ? t('Muskeln sind nach 54 h wieder bereit (Schultern, Waden, Bauch, Unterarme, Nacken nach 36 h).', 'Muscles are ready again after 54 h (shoulders, calves, abs, forearms, neck after 36 h).')
                : store.settings.recoverySpeed === 'slow'
                  ? t('Muskeln sind nach 96 h wieder bereit (Schultern, Waden, Bauch, Unterarme, Nacken nach 64 h).', 'Muscles are ready again after 96 h (shoulders, calves, abs, forearms, neck after 64 h).')
                  : t('Muskeln sind nach 72 h wieder bereit (Schultern, Waden, Bauch, Unterarme, Nacken nach 48 h).', 'Muscles are ready again after 72 h (shoulders, calves, abs, forearms, neck after 48 h).')}
              {' '}{t('Gilt für die Erholung in der Muskelkarte und im Widget.', 'Used for recovery in the muscle map and the widget.')}
            </div>
          </div>
        
          <div className="section-title"><h2>{t('Ernährung', 'Nutrition')}</h2></div>
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1 }}>{t('Mahlzeiten aufteilen', 'Split into meals')}<div className="faint" style={{ fontSize: 13 }}>{t('Frühstück, Mittag, Abend und Snacks getrennt', 'Breakfast, lunch, dinner and snacks separately')}</div></div>
            <div className="segmented" style={{ width: 120 }}>
              <button className={!store.settings.mealSections ? 'on' : ''} onClick={() => store.saveSettings({ ...store.settings, mealSections: false })}>{t('Aus', 'Off')}</button>
              <button className={store.settings.mealSections ? 'on' : ''} onClick={() => store.saveSettings({ ...store.settings, mealSections: true })}>{t('An', 'On')}</button>
            </div>
          </div>
          <Toggle label={t('Wöchentlicher Kalorien-Check-in', 'Weekly calorie check-in')} sub={t('Echter Verbrauch + neues Ziel, jede Woche (ab Solo)', 'Real expenditure + new target, every week (from Solo)')}
            on={store.settings.checkin !== false} set={(v) => store.saveSettings({ ...store.settings, checkin: v })} />
          <Toggle label={t('Sport-kcal zum Tagesziel', 'Add sport kcal to the daily target')} sub={t('Eingetragene Aktivität erhöht das Ziel um die Hälfte der verbrannten kcal', 'Logged activity raises the target by half of the burned kcal')}
            on={!!store.settings.sportKcal} set={(v) => store.saveSettings({ ...store.settings, sportKcal: v })} />

          <div className="section-title"><h2>{t('Körper', 'Body')}</h2></div>
          <Toggle label={t('Gewichts-Trendlinie', 'Weight trend line')} sub={t('Geglättetes Gewicht ohne Tagesschwankungen', 'Smoothed weight without daily swings')}
            on={store.settings.weightTrend !== false} set={(v) => store.saveSettings({ ...store.settings, weightTrend: v })} />
        </>
      )}

      {sec === 'account' && (
        <>
          {late && <SyncBanner online={sync.online} full={sync.full} />}
          <CloudCard toast={toast} />
          <AiCreditCard toast={toast} />
          <div className="section-title"><h2>{t('Sicherung als Datei', 'Backup file')}</h2></div>
          <div className="card">
          <div className="grid-3 num" style={{ textAlign: 'center' }}>
            <div><div style={{ fontSize: 22, fontWeight: 700 }}>{store.workouts.length}</div><div className="faint" style={{ fontSize: 12 }}>Workouts</div></div>
            <div><div style={{ fontSize: 22, fontWeight: 700 }}>{store.exercises.length}</div><div className="faint" style={{ fontSize: 12 }}>{t('Übungen', 'Exercises')}</div></div>
            <div><div style={{ fontSize: 22, fontWeight: 700 }}>{store.weights.length}</div><div className="faint" style={{ fontSize: 12 }}>{t('Gewichte', 'Weights')}</div></div>
          </div>
          <p className="faint" style={{ fontSize: 13, marginTop: 14 }}>
            {t('Alles wird auf diesem Gerät gespeichert', 'Everything is stored on this device')}{persisted ? t(' und ist vor automatischem Löschen geschützt', ' and protected from automatic deletion') : ''}.
            {' '}{t('Mach regelmäßig eine Sicherung, z. B. in iCloud Drive.', 'Make a backup regularly, e.g. to iCloud Drive.')}
            {lastBackup ? t(` Letzte Sicherung: ${lastBackup.slice(0, 10)}.`, ` Last backup: ${lastBackup.slice(0, 10)}.`) : t(' Noch keine Sicherung erstellt.', ' No backup made yet.')}
          </p>
          <div className="grid-2" style={{ marginTop: 14 }}>
            <button className="btn btn-chrome" onClick={exportBackup}>{t('Sichern', 'Back up')}</button>
            <button className="btn btn-ghost" onClick={() => file.current?.click()}>{t('Wiederherstellen', 'Restore')}</button>
          </div>
        </div>
        </>
      )}



      {sec === 'help' && (
        <>
          <button className="card subtle-link" onClick={openOnboarding}>
            <span style={{ flex: 1 }}>
              {t('Einführung ansehen', 'Watch the intro')}
              <span className="faint" style={{ display: 'block', fontSize: 12 }}>{t('Alle Funktionen von VIS kurz erklärt', 'Every VIS feature, briefly explained')}</span>
            </span>
            <Icon.chevron />
          </button>
          <FeedbackCard toast={toast} />
          <div className="section-title"><h2>{t('Rechtliches', 'Legal')}</h2></div>
          <div className="card set-menu">
          {([['privacy', t('Datenschutzerklärung', 'Privacy policy')], ['terms', t('Nutzungsbedingungen', 'Terms of use')], ['imprint', t('Impressum', 'Imprint')]] as const).map(([d, label]) => (
            <button key={d} onClick={() => { haptic(); openLegal(d) }}>
              <span className="grow">{label}</span>
              <Icon.chevron />
            </button>
          ))}
        </div>
        </>
      )}
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
    </div>
  )
}

/** The icon grid: everyone sees them all, choosing one needs Solo or Ultra. */
function IconPicker({ toast }: { toast: (t: string) => void }) {
  const store = useStore()
  const plan = usePlan()
  const paid = !!(plan?.plan && plan.active)
  // 'aurora' is the standard picture now
  const current = store.settings.appIcon === 'aurora' ? 'default' : store.settings.appIcon ?? 'default'
  const [busy, setBusy] = useState(false)
  const pick = async (id: AppIconId) => {
    if (id === current || busy) return
    haptic()
    if (id !== 'default' && !paid) { openPaywall('icons'); return }
    setBusy(true)
    try {
      await applyAppIcon(id)
      await store.saveSettings({ ...store.settings, appIcon: id })
      if (!nativeIcons()) toast(t('Icon gespeichert', 'Icon saved'))
    } catch (e) {
      toast(t('Icon konnte nicht gewechselt werden: ', 'Could not change the icon: ') + (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="card icon-pick">
        {APP_ICONS.map((ic) => {
          const locked = ic.id !== 'default' && !paid
          return (
            <button key={ic.id} className={'icon-opt' + (ic.id === current ? ' on' : '') + (locked ? ' locked' : '')} onClick={() => pick(ic.id)} disabled={busy}>
              <span className="icon-opt-img">
                <img src={iconSrc(ic.id)} alt="" loading="lazy" />
                {locked && <i className="icon-lock" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13Z" /></svg></i>}
              </span>
              <span className="icon-opt-name">{ic.name()}</span>
            </button>
          )
        })}
      </div>
      <p className="faint" style={{ fontSize: 13, margin: '12px 4px 0' }}>
        {paid
          ? nativeIcons()
            ? t('Das Icon wechselt sofort am Home-Bildschirm.', 'The icon changes right away on your home screen.')
            : t('Im Browser ändert sich das Tab-Icon. Am Home-Bildschirm gilt es, wenn du VIS neu hinzufügst – in der App sofort.', 'In the browser the tab icon changes. On the home screen it applies when you add VIS again – in the app right away.')
          : t('Eigene App-Icons gibt es ab Solo. Kündigst du, kommt das Standard-Icon zurück.', 'Custom app icons come with every plan from Solo. If you cancel, the standard icon returns.')}
      </p>
    </>
  )
}

/** The cloud is behind this device: say so, calmly – nothing is lost, it catches up by itself. */
function SyncBanner({ online, full, onOpen }: { online: boolean; full?: boolean; onOpen?: () => void }) {
  const body = (
    <>
      <span className="sync-dot" data-on="0" />
      <span className="grow">
        <b>{full ? t('Cloud-Backup pausiert', 'Cloud backup paused') : t('Backup nicht aktuell', 'Backup not up to date')}</b>
        <small>{full
          ? t('Der Cloud-Speicher ist gerade voll. Alles bleibt auf dem Gerät gespeichert und wird hochgeladen, sobald wieder Platz ist.', 'Cloud storage is full right now. Everything stays saved on this device and uploads once there is room again.')
          : online
          ? t('Upload hat gerade nicht geklappt – wird automatisch nachgeholt. Alles ist auf dem Gerät gespeichert.', 'The upload didn’t go through – it will retry by itself. Everything is saved on this device.')
          : t('Kein Internet – alles ist auf dem Gerät gespeichert und wird hochgeladen, sobald du wieder online bist.', 'No internet – everything is saved on this device and uploads as soon as you are back online.')}</small>
      </span>
    </>
  )
  return onOpen
    ? <button className="sync-banner" onClick={onOpen}>{body}<Icon.chevron /></button>
    : <div className="sync-banner">{body}</div>
}

/** an on/off row like the meal sections switch */
function Toggle({ label, sub, on, set }: { label: string; sub: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1 }}>{label}<div className="faint" style={{ fontSize: 13 }}>{sub}</div></div>
      <div className="segmented" role="group" aria-label={label} style={{ width: 120, flexShrink: 0 }}>
        <button className={!on ? 'on' : ''} onClick={() => set(false)}>{t('Aus', 'Off')}</button>
        <button className={on ? 'on' : ''} onClick={() => set(true)}>{t('An', 'On')}</button>
      </div>
    </div>
  )
}
