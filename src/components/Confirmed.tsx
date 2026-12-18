import { useEffect, useState } from 'react'
import { MIN_PASSWORD, setFirstPassword, supabase } from '../cloud'
import { t } from '../i18n'

/**
 * Where the link in the sign-up e-mail lands. Instead of opening the whole web
 * app in the browser (easy to mix up with the installed app), it only confirms
 * and sends the user back to the VIS app.
 */
export function Confirmed({ error }: { error: string | null }) {
  const [done, setDone] = useState(false)
  /** new account from the sign-up mail: the password is set here, after the address is confirmed */
  const [step, setStep] = useState<'check' | 'password' | 'saved' | 'plain'>('check')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    // let Supabase take the session from the link (shared with the installed app
    // where the browser and the app share storage), then clean the address
    ;(async () => {
      let needs = false
      try { needs = !!(await supabase?.auth.getSession())?.data.session?.user.user_metadata?.needs_password } catch { /* the link still confirmed the address */ }
      history.replaceState(null, '', location.pathname)
      setStep(needs && !error ? 'password' : 'plain')
      setDone(true)
    })()
  }, [error])
  const short = pw.length < MIN_PASSWORD
  const save = async () => {
    setBusy(true); setErr(null)
    try { await setFirstPassword(pw); setStep('saved'); setPw(''); setPw2('') } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  // in a normal browser the account is signed in now: offer to go straight into the web app
  const web = /^https?:$/.test(location.protocol)
  return (
    <div className="cf">
      <div className="cf-glow" />
      <div className={'cf-mark' + (error ? ' err' : '')}>
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle className="cf-ring" cx="32" cy="32" r="28" />
          {error
            ? <path className="cf-check" d="M23 23l18 18M41 23L23 41" />
            : <path className="cf-check" d="M19 33l9 9 17-19" />}
        </svg>
      </div>
      <div className="cf-brand chrome-text">VIS</div>
      {error ? (
        <>
          <h1>{t('Link abgelaufen', 'Link expired')}</h1>
          <p>{t('Dieser Bestätigungslink gilt nicht mehr. Öffne die VIS-App und erstell das Konto nochmal – du bekommst einen neuen Link. Ist die E-Mail schon bestätigt, nutze „Passwort vergessen“.', 'This confirmation link is no longer valid. Open the VIS app and create the account again – you’ll get a new link. If the email is already confirmed, use “Forgot password”.')}</p>
        </>
      ) : step === 'password' ? (
        <form className="cf-form" onSubmit={(e) => { e.preventDefault(); if (!busy && !short && pw === pw2) void save() }}>
          <h1>{t('E-Mail bestätigt', 'Email confirmed')}</h1>
          <p>{t('Leg jetzt dein Passwort fest. Damit meldest du dich in der VIS-App an.', 'Now set your password. You’ll use it to sign in to the VIS app.')}</p>
          <label className="lbl" htmlFor="cf-pw">{t('Passwort', 'Password')}</label>
          <input id="cf-pw" className="input" type="password" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
          <p className={'pw-rule' + (pw && short ? ' bad' : pw ? ' ok' : '')}>
            {!short ? '✓ ' : ''}{t(`Mindestens ${MIN_PASSWORD} Zeichen`, `At least ${MIN_PASSWORD} characters`)}
          </p>
          <label className="lbl" htmlFor="cf-pw2">{t('Passwort wiederholen', 'Repeat password')}</label>
          <input id="cf-pw2" className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {pw2 && pw2 !== pw && <p className="pw-rule bad">{t('Stimmt nicht überein', "Doesn't match")}</p>}
          {err && <p className="pw-rule bad" role="alert">{err}</p>}
          <button className="btn btn-chrome btn-block" style={{ marginTop: 16 }} disabled={busy || short || pw !== pw2}>{busy ? t('Speichere…', 'Saving…') : t('Passwort festlegen', 'Set password')}</button>
        </form>
      ) : step === 'saved' ? (
        <>
          <h1>{t('Konto fertig', 'Account ready')}</h1>
          <p>{t('Dein Passwort ist gespeichert. Geh zurück in die VIS-App und melde dich mit deiner E-Mail und dem neuen Passwort an – ab dann sichert VIS alles automatisch in der Cloud.', 'Your password is saved. Go back to the VIS app and sign in with your email and new password – from then on VIS backs up everything to the cloud automatically.')}</p>
          {web && <a className="btn btn-ghost btn-block" style={{ marginTop: 16 }} href={location.pathname}>{t('Oder im Browser weiter', 'Or continue in the browser')}</a>}
        </>
      ) : step === 'plain' ? (
        <>
          <h1>{t('E-Mail bestätigt', 'E-mail confirmed')}</h1>
          <p>{t('Dein Konto ist aktiv. Geh jetzt zurück in die VIS-App und melde dich dort mit deiner E-Mail und deinem Passwort an – ab dann sichert VIS alles automatisch in der Cloud.', 'Your account is active. Go back to the VIS app and sign in there with your e-mail and password – from then on VIS backs up everything to the cloud automatically.')}</p>
        </>
      ) : null}
      {step !== 'password' && <div className={'cf-hint' + (done ? ' in' : '')}>{t('Du kannst dieses Fenster jetzt schließen.', 'You can close this window now.')}</div>}
    </div>
  )
}

/** The e-mail link's result in the address, or null when this is a normal start. */
export function confirmationFromUrl(): { error: string | null } | null {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''))
  const q = new URLSearchParams(location.search)
  const type = h.get('type') ?? q.get('type')
  const err = h.get('error_code') ?? q.get('error_code') ?? h.get('error') ?? q.get('error')
  if (type === 'signup' || type === 'email_change' || type === 'email') return { error: null }
  if (err && (h.get('error_description') ?? q.get('error_description') ?? '').toLowerCase().match(/link|otp|expired|invalid/)) return { error: err }
  return null
}
