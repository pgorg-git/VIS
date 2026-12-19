import { t } from './i18n'
import { useSyncExternalStore } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Snapshot } from './db'
import { LEGAL_VERSION } from './legalTexts'

/**
 * Cloud backup: every change uploads a full snapshot as a new row in `backups`
 * (the database keeps the 2 newest plus one per day – 1, 3 or 14 days by plan, migration 0016;
 * after 30 days without an upload only the newest, migration 0017). Row level security limits every
 * user to their own rows, so the public publishable key is safe to ship.
 *
 * Snapshots are gzipped before upload (column `gz`, lossless, ~10× smaller than the JSON);
 * older rows and devices without CompressionStream use the plain `data` column. Both are read.
 */
const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const cloudConfigured = !!(URL && KEY)
export const supabase: SupabaseClient | null = cloudConfigured
  ? createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'vis.auth' } })
  : null

/**
 * Where links in emails (confirmation, password reset) lead: the web app itself, or –
 * from the native app, whose pages aren't reachable from a mail – the public web version.
 */
const WEB_URL = 'https://pgorg-git.github.io/VIS/'
export const appUrl = () => (/^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : WEB_URL)

/**
 * Password reset: the mail link opens the app with a one-time recovery session
 * (#…type=recovery). Read the hash right away – supabase-js clears it while it signs
 * in – and listen for the event, so the "new password" sheet can open wherever the app is.
 */
let recovery = typeof location !== 'undefined' && /type=recovery/.test(location.hash)
const recoverySubs = new Set<() => void>()
const setRecovery = (v: boolean) => { recovery = v; recoverySubs.forEach((f) => f()) }
supabase?.auth.onAuthStateChange((e, s) => {
  if (e === 'PASSWORD_RECOVERY') setRecovery(true)
  // remember how this device signed in last, for the "Zuletzt verwendet" tag
  const p = s?.user.app_metadata?.provider
  if (e === 'SIGNED_IN' && (p === 'apple' || p === 'google' || p === 'email')) LS.set('vis.lastAuth', p)
})

/** The sign-in method last used on this device ('apple' | 'google' | 'email'), or null. */
export const lastAuth = (): string | null => LS.get('vis.lastAuth')
export function usePasswordRecovery(): [boolean, () => void] {
  const on = useSyncExternalStore((f) => { recoverySubs.add(f); return () => recoverySubs.delete(f) }, () => recovery)
  return [on, () => setRecovery(false)]
}

/** Sends the reset mail. Says nothing about whether the address has an account. */
export async function requestPasswordReset(email: string) {
  const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: appUrl() })
  if (error) throw new Error(translate(error.message))
}

/** Sets a new password for the signed-in (or recovering) account. */
export async function setNewPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new Error(t(`Passwort braucht mindestens ${MIN_PASSWORD} Zeichen`, `Password needs at least ${MIN_PASSWORD} characters`))
  const { error } = await supabase!.auth.updateUser({ password, data: { needs_password: false } })
  if (error) throw new Error(translate(error.message))
}

/**
 * Sync status for the UI: `pending` = changes on this device that are not in the cloud yet,
 * `failed` = the last upload attempt did not get through (no internet, server down).
 * Everything is saved on the device first anyway; the upload follows when it can.
 */
/** `full`: the server refused new backups because the database is nearly full (migration 0022). */
export interface SyncStatus { pending: boolean; failed: boolean; online: boolean; full?: boolean }
let status: SyncStatus = { pending: false, failed: false, online: typeof navigator === 'undefined' ? true : navigator.onLine !== false }
const subs = new Set<() => void>()
export function setSync(p: Partial<SyncStatus>) {
  const next = { ...status, ...p }
  if (next.pending === status.pending && next.failed === status.failed && next.online === status.online && next.full === status.full) return
  status = next
  subs.forEach((f) => f())
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => setSync({ online: true }))
  window.addEventListener('offline', () => setSync({ online: false }))
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => status)
}
/** True when the cloud is behind this device and the upload could not happen yet. */
export const behind = (s: SyncStatus) => cloudReady() && s.pending && (s.failed || !s.online)

export interface BackupMeta { id: number; created_at: string; workouts: number }

const LS = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string | null) => {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* ignore */ }
  },
}

/** Auto-upload starts only after the user decided what to do with existing cloud data. */
export const cloudReady = () => LS.get('vis.cloudReady') === '1'
export const setCloudReady = (v: boolean) => LS.set('vis.cloudReady', v ? '1' : null)
export const lastSync = () => LS.get('vis.lastSync')

/** id of the backup row this device last wrote or loaded – newer rows come from another device */
const cloudId = () => Number(LS.get('vis.cloudId')) || null
/** Remember that this device now has exactly the content of backup `id`. */
export function markSynced(snap: Snapshot, id: number, at: string) {
  LS.set('vis.cloudId', String(id))
  LS.set('vis.lastHash', hash(JSON.stringify(snap)))
  LS.set('vis.lastSync', at)
}
/** True if `snap` differs from what this device last uploaded or loaded. */
export const changedSinceSync = (snap: Snapshot) => LS.get('vis.lastHash') !== hash(JSON.stringify(snap))

/**
 * The newest backup if it was written by another device after this one last synced,
 * otherwise null.
 */
export async function newerBackup(): Promise<{ id: number; created_at: string; data: Snapshot } | null> {
  if (!supabase || !cloudReady() || !(await getSession())) return null
  const { data, error } = await supabase.from('backups').select('id, created_at').order('id', { ascending: false }).limit(1)
  if (error) throw new Error(error.message)
  const top = data?.[0] as { id: number; created_at: string } | undefined
  if (!top) return null
  const mine = cloudId()
  if (mine != null) {
    if (top.id <= mine) return null
  } else {
    // installs from before this existed: compare times (2 s slack for clock skew)
    const last = Date.parse(lastSync() ?? '')
    if (!last || Date.parse(top.created_at) <= last + 2000) {
      LS.set('vis.cloudId', String(top.id))
      return null
    }
  }
  return { ...top, data: await fetchBackup(top.id) }
}

// gzip in the browser: CompressionStream (iOS 16.4+, Android Chrome 80+)
const canGzip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

async function gzipHex(s: string): Promise<string> {
  const buf = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
  let hex = '\\x'
  for (let i = 0; i < buf.length; i++) hex += (buf[i] < 16 ? '0' : '') + buf[i].toString(16)
  return hex
}

async function gunzipHex(hex: string): Promise<string> {
  if (typeof DecompressionStream === 'undefined') throw new Error(t('Dieses Backup braucht eine neuere iOS-Version zum Laden.', 'This backup needs a newer iOS version to load.'))
  const h = hex.startsWith('\\x') ? hex.slice(2) : hex
  const buf = new Uint8Array(h.length / 2)
  for (let i = 0; i < buf.length; i++) buf[i] = parseInt(h.substr(i * 2, 2), 16)
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return `${s.length}:${h}`
}

/** The account agreed to the current terms and the health-data consent (see ConsentGate). */
export function hasConsent(s: Session | null) {
  return (s?.user.user_metadata as { consent?: { v?: string } } | undefined)?.consent?.v === LEGAL_VERSION
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null
  return (await supabase.auth.getSession()).data.session
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase!.auth.signInWithPassword({ email, password })
  if (error) throw new Error(translate(error.message))
}

/** `consent` goes into the account's metadata; the database logs it (migration 0019). */
/** New accounts need at least this many characters (sign-in with older, shorter passwords still works). */
export const MIN_PASSWORD = 8

/**
 * New account, the usual way round: only the e-mail now. The account gets a random
 * password nobody knows and the flag `needs_password`; the confirmation link opens
 * a page where the user sets the real password (see Confirmed). Until then nobody
 * can sign in with it.
 */
export async function signUp(email: string, consent: Record<string, unknown>) {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const placeholder = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  const { error } = await supabase!.auth.signUp({
    email, password: placeholder, options: { emailRedirectTo: appUrl(), data: { consent, needs_password: true } },
  })
  if (error) throw new Error(translate(error.message))
}

/** Sets the password of a just-confirmed account (from the link in the sign-up mail). */
export async function setFirstPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new Error(t(`Passwort braucht mindestens ${MIN_PASSWORD} Zeichen`, `Password needs at least ${MIN_PASSWORD} characters`))
  const { error } = await supabase!.auth.updateUser({ password, data: { needs_password: false } })
  if (error) throw new Error(translate(error.message))
}

/** Accept the current legal texts for a signed-in account (logged by the database). */
export async function saveConsent(consent: Record<string, unknown>) {
  const { error } = await supabase!.auth.updateUser({ data: { consent } })
  if (error) throw new Error(error.message)
}

/** Deletes the account and everything stored with it in the cloud (data on the device stays). */
export async function deleteAccount() {
  const { error } = await supabase!.rpc('delete_my_account')
  if (error) throw new Error(error.message)
  try { await supabase!.auth.signOut({ scope: 'local' }) } catch { /* account is gone already */ }
  setCloudReady(false)
  LS.set('vis.lastHash', null)
  LS.set('vis.cloudId', null)
  LS.set('vis.lastSync', null)
  LS.set('vis.lastAuth', null)
}

export async function signOut() {
  await supabase?.auth.signOut()
  setCloudReady(false)
  LS.set('vis.lastHash', null)
  LS.set('vis.cloudId', null)
}

export async function listBackups(): Promise<BackupMeta[]> {
  const { data, error } = await supabase!.from('backups').select('id, created_at, workouts').order('created_at', { ascending: false }).limit(30)
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function fetchBackup(id: number): Promise<Snapshot> {
  const { data, error } = await supabase!.from('backups').select('data, gz').eq('id', id).single()
  if (error) throw new Error(error.message)
  const row = data as { data: Snapshot | null; gz: string | null }
  if (row.gz) return JSON.parse(await gunzipHex(row.gz)) as Snapshot
  if (!row.data) throw new Error(t('Backup ist leer', 'Backup is empty'))
  return row.data
}

/** Uploads unless identical to the last upload. Returns true if a row was written. */
export async function upload(snap: Snapshot, force = false): Promise<boolean> {
  if (!supabase) return false
  const session = await getSession()
  if (!session) return false
  // health data only goes to the cloud with consent to the current texts (accounts from
  // Google / Apple sign-in give it in the ConsentGate right after the first sign-in)
  if (!hasConsent(session)) return false
  const json = JSON.stringify(snap)
  const h = hash(json)
  if (!force && LS.get('vis.lastHash') === h) return false
  const workouts = snap.workouts.filter((w) => w.status === 'done').length
  // packed when the device can (the original string, so restoring gives back exactly this snapshot)
  let row: { data?: Snapshot; gz?: string; workouts: number } = { data: snap, workouts }
  if (canGzip) {
    try { row = { gz: await gzipHex(json), workouts } } catch { /* keep plain */ }
  }
  const { data, error } = await supabase.from('backups').insert(row).select('id, created_at').single()
  if (error) throw new Error(error.message)
  LS.set('vis.lastHash', h)
  LS.set('vis.lastSync', data?.created_at ?? new Date().toISOString())
  if (data?.id) LS.set('vis.cloudId', String(data.id))
  return true
}

function translate(msg: string) {
  if (/invalid login credentials/i.test(msg)) return t('E-Mail oder Passwort falsch', 'Wrong email or password')
  if (/email not confirmed/i.test(msg)) return t('Bitte zuerst den Link in der Bestätigungs-Mail öffnen', 'Please open the link in the confirmation email first')
  if (/already registered/i.test(msg)) return t('Diese E-Mail ist schon registriert – bitte anmelden', 'This email is already registered – please sign in')
  if (/rate limit|security purposes|only request this after/i.test(msg)) return t('Zu viele Versuche – bitte in einer Minute nochmal', 'Too many attempts – please try again in a minute')
  if (/different from the old password|same.*password/i.test(msg)) return t('Das neue Passwort muss sich vom alten unterscheiden', 'The new password must differ from the old one')
  if (/session|jwt|expired/i.test(msg)) return t('Der Link ist abgelaufen – fordere bitte einen neuen an', 'The link has expired – please request a new one')
  if (/password/i.test(msg) && /(at least|characters|short)/i.test(msg)) return t(`Passwort braucht mindestens ${MIN_PASSWORD} Zeichen`, `Password needs at least ${MIN_PASSWORD} characters`)
  return msg
}
