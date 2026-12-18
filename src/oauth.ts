/**
 * Sign in with Google or Apple.
 *
 * - Browser / web app: the normal Supabase redirect (Google or Apple page, back to the app).
 * - iOS app: Apple with the native "Sign in with Apple" sheet (an ID token goes to Supabase),
 *   Google in Apple's secure login window (ASWebAuthenticationSession) – Google blocks
 *   logins inside app web views, and the window shares the Safari sign-in.
 *
 * The buttons only show for providers that are switched on in Supabase
 * (Authentication › Providers), so nothing breaks before that is set up.
 * New accounts from here have no consent yet: the ConsentGate asks right after the
 * first sign-in, and nothing is backed up before that (cloud.upload).
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { appUrl, supabase } from './cloud'
import { t } from './i18n'

export type Provider = 'google' | 'apple'

interface SignInPlugin {
  /** native Sign in with Apple; `nonce` is the SHA-256 (hex) of the raw nonce */
  apple(o: { nonce: string }): Promise<{ idToken: string; givenName?: string; familyName?: string }>
  /** opens `url` in ASWebAuthenticationSession, resolves with the callback URL */
  web(o: { url: string; scheme: string }): Promise<{ url: string }>
}
const SignIn = registerPlugin<SignInPlugin>('SignIn')

const native = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'
/** the iOS app's own address scheme for the login callback – must be in Supabase's redirect URLs */
export const NATIVE_CALLBACK = 'com.vis.fitness://login-callback'

let cached: Promise<Record<Provider, boolean>> | null = null
/** Which providers are switched on in Supabase (public auth settings). */
export function enabledProviders(): Promise<Record<Provider, boolean>> {
  cached ??= (async () => {
    // Android app: Google blocks logins in app web views and there is no native flow yet (LAUNCH.md)
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() !== 'ios') return { google: false, apple: false }
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
    const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
    if (!url || !key) return { google: false, apple: false }
    try {
      const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      const s = (await r.json()) as { external?: Record<string, boolean> }
      return { google: !!s.external?.google, apple: !!s.external?.apple }
    } catch {
      cached = null
      return { google: false, apple: false }
    }
  })()
  return cached
}

export function useProviders() {
  const [p, setP] = useState<Record<Provider, boolean>>({ google: false, apple: false })
  useEffect(() => { void enabledProviders().then(setP) }, [])
  return p
}

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')

function cancelled(e: unknown) {
  return /cancel/i.test(String((e as Error)?.message ?? e))
}

/** Signs in; resolves false when the user cancelled. Throws with a readable message otherwise. */
export async function signInWithProvider(provider: Provider): Promise<boolean> {
  if (!supabase) throw new Error(t('Cloud ist nicht eingerichtet', 'Cloud is not set up'))
  try {
    if (native() && provider === 'apple') {
      const raw = hex(crypto.getRandomValues(new Uint8Array(32)))
      const hashed = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))
      const r = await SignIn.apple({ nonce: hashed })
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: r.idToken, nonce: raw })
      if (error) throw error
      // Apple gives the name only the very first time: keep it
      const name = [r.givenName, r.familyName].filter(Boolean).join(' ').trim()
      if (name) await supabase.auth.updateUser({ data: { full_name: name.slice(0, 80) } }).catch(() => {})
      return true
    }
    if (native()) {
      const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: NATIVE_CALLBACK, skipBrowserRedirect: true } })
      if (error || !data.url) throw error ?? new Error('no url')
      const back = await SignIn.web({ url: data.url, scheme: NATIVE_CALLBACK.split(':')[0] })
      const u = new URL(back.url)
      const p = new URLSearchParams(u.hash.replace(/^#/, '') || u.search)
      if (p.get('error')) throw new Error(p.get('error_description') ?? p.get('error') ?? '')
      const code = new URLSearchParams(u.search).get('code')
      if (code) {
        const { error: e } = await supabase.auth.exchangeCodeForSession(code)
        if (e) throw e
        return true
      }
      const access_token = p.get('access_token'), refresh_token = p.get('refresh_token')
      if (!access_token || !refresh_token) throw new Error('no session')
      const { error: e } = await supabase.auth.setSession({ access_token, refresh_token })
      if (e) throw e
      return true
    }
    // browser: leaves the page and comes back signed in
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: appUrl() } })
    if (error) throw error
    return true
  } catch (e) {
    if (cancelled(e)) return false
    const name = provider === 'apple' ? 'Apple' : 'Google'
    throw new Error(t(`Anmeldung mit ${name} hat nicht geklappt – bitte nochmal versuchen.`, `Signing in with ${name} didn't work – please try again.`))
  }
}
