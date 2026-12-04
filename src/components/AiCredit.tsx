import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSession, supabase } from '../cloud'
import { dec, t } from '../i18n'

/**
 * AI access and plans (public.ai_access, migrations 0011 + 0012):
 *   dev    - the developer: estimated API balance, top-ups, everyone's use, hands out plans
 *   fam    - unlimited, own use in $
 *   solo / ultra - paid plans with a monthly quota; they only ever see a percentage
 *   free   - no AI (a friend without a subscription)
 * `friend` is a status on top: half price on every paid plan with a lower limit.
 *
 * Paid plans (monthly AI limit in migration 0015): Solo = the limit for normal use,
 * Solo+ = 150 % of it, Ultra = 200 % plus the coach. Solo+ is priced just under Ultra
 * on purpose, so Ultra looks like the obvious pick.
 */
export type Plan = 'dev' | 'fam' | 'free' | 'solo' | 'soloplus' | 'ultra'
export type PaidPlan = 'solo' | 'soloplus' | 'ultra'

export const PLANS = {
  solo: { name: 'Solo', month: 5, year: 50, limit: 100 },
  soloplus: { name: 'Solo+', month: 8, year: 80, limit: 150 },
  ultra: { name: 'Ultra', month: 10, year: 100, limit: 200 },
} as const

/** what a plan costs; friends pay half */
export const planPrice = (k: PaidPlan, yearly: boolean, friend = false) => {
  const v = yearly ? PLANS[k].year : PLANS[k].month
  return friend ? v / 2 : v
}
/** the AI limit in words: Solo is the normal-use limit, the others a share of it */
export const planLimit = (k: PaidPlan) => (k === 'solo' ? t('Limit für Normalgebrauch', 'Limit for normal use') : t(`${PLANS[k].limit} % Limit`, `${PLANS[k].limit}% limit`))
/** 5 → "5", 2.5 → "2,50" */
export const fmtEuro = (v: number) => (Number.isInteger(v) ? String(v) : dec(v, 2))

/** AI use of one account with access (only the developer sees these). */
export interface Person {
  userId: string; email: string; monthUsd: number; openUsd: number; totalUsd: number
  uses: number; settledAt: string | null; isMe: boolean
  plan: Plan; period: 'month' | 'year' | null; paidUntil: string | null; limitUsd: number | null; friend: boolean
}

export interface Credit {
  /** null = no access yet (offer a plan) */
  plan: Plan | null
  active: boolean
  period: 'month' | 'year' | null
  paidUntil: string | null
  resetsAt: string | null
  /** paid plans: share of this month's quota used, 0–100 */
  usedPct: number | null
  /** friend status: half-price plans */
  friend: boolean
  // dev and fam only ($):
  monthUsed: number; used: number; uses: number
  // dev only:
  balance: number; topups: number; people: Person[]
}

export const isPaid = (p: Plan | null | undefined): p is PaidPlan => p === 'solo' || p === 'soloplus' || p === 'ultra'

// ---- plan state for the AI buttons. Read synchronously on tap, so a file
// picker can still open from the same tap; undefined = not known yet.
export type PlanState = {
  plan: Plan | null; active: boolean; signedIn: boolean; friend: boolean; welcome: 'fam' | 'friend' | null
  /** free taste for accounts without a plan, per month: food text entries / phase planner runs left */
  free?: { text: number; plan: number }
} | undefined
/** what Free gets each month (supabase/migrations/0017_free_ai_trial.sql) */
export const FREE_AI = { text: 2, plan: 1 }
let planState: PlanState
const listeners = new Set<() => void>()
const publish = (s: PlanState) => { planState = s; listeners.forEach((f) => f()) }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

export function refreshPlan() {
  (async () => {
    if (!supabase || !(await getSession())) return publish({ plan: null, active: false, signedIn: false, friend: false, welcome: null })
    const [{ data, error }, freeRes] = await Promise.all([supabase.rpc('ai_my_plan'), supabase.rpc('ai_my_free')])
    if (error) return
    publishRow(((data ?? []) as Record<string, unknown>[])[0])
    const f = ((freeRes.data ?? []) as { text_left: number; plan_left: number }[])[0]
    if (f && planState) publish({ ...planState, free: { text: f.text_left, plan: f.plan_left } })
  })().catch(() => {})
}

const publishRow = (me: Record<string, unknown> | undefined) => publish({
  plan: (me?.plan as Plan) ?? null, active: !!me?.active, signedIn: true,
  friend: !!me?.friend, welcome: (me?.welcome as 'fam' | 'friend' | null) ?? null,
})

export const usePlan = () => useSyncExternalStore(subscribe, () => planState)

/** after a free use: the server says how many are left */
export function setFreeLeft(free: { text_left: number; plan_left: number }) {
  if (planState) publish({ ...planState, free: { text: free.text_left, plan: free.plan_left } })
}

/** the welcome pop-up was shown: clear it on the server and here */
export async function ackWelcome() {
  if (planState) publish({ ...planState, welcome: null })
  await supabase?.rpc('ai_ack_welcome')
}
/** the plans page; `reason` explains why it opened (e.g. the template limit) */
export const openPaywall = (reason?: unknown) => window.dispatchEvent(new CustomEvent('vis-paywall', { detail: typeof reason === 'string' ? reason : undefined }))

/** Free keeps up to 3 workout templates; every paid plan has no limit. */
export const FREE_TEMPLATES = 3
/** how many templates the current plan allows, null = no limit (or the plan is not known yet) */
export const templateLimit = (): number | null => (!planState || (planState.plan && planState.active) ? null : FREE_TEMPLATES)
/** true if one more template may be created; otherwise the plans page opens and says why */
export function requireTemplateSlot(count: number): boolean {
  const l = templateLimit()
  if (l == null || count < l) return true
  openPaywall('templates')
  return false
}

/** true if the AI may be used; otherwise opens the plans page */
export function requireAi(kind?: 'text' | 'plan'): boolean {
  if (!planState || (planState.plan && planState.active)) return true
  // Free (signed in): food text entry and the phase planner have a few free uses per month
  if (kind && planState.signedIn && (planState.free?.[kind] ?? FREE_AI[kind]) > 0) return true
  openPaywall(kind ? 'free-' + kind : undefined)
  return false
}

/** small line under an AI button: how many free uses are left (Free accounts only) */
export function FreeHint({ kind }: { kind: 'text' | 'plan' }) {
  const s = usePlan()
  const h = freeHint(kind, s)
  return h ? <div className="ai-free">{h}</div> : null
}

/** "noch 1 von 2 gratis diesen Monat" for Free accounts; null for plans / when unknown */
export function freeHint(kind: 'text' | 'plan', s: PlanState): string | null {
  if (!s || !s.signedIn || (s.plan && s.active)) return null
  const left = s.free?.[kind] ?? FREE_AI[kind]
  return left > 0
    ? t(`Gratis: noch ${left} von ${FREE_AI[kind]} diesen Monat`, `Free: ${left} of ${FREE_AI[kind]} left this month`)
    : t('Gratis-Kontingent für diesen Monat aufgebraucht', 'Free uses for this month are used up')
}

export async function fetchCredit(): Promise<Credit | null> {
  if (!supabase || !(await getSession())) return null
  const { data: rows, error } = await supabase.rpc('ai_my_plan')
  if (error) return null
  const me = ((rows ?? []) as Record<string, unknown>[])[0]
  publishRow(me)
  const base: Credit = {
    plan: null, active: false, period: null, paidUntil: null, resetsAt: null, usedPct: null, friend: false,
    monthUsed: 0, used: 0, uses: 0, balance: 0, topups: 0, people: [],
  }
  if (!me) return base
  const plan = me.plan as Plan
  const c: Credit = {
    ...base, plan, active: !!me.active,
    period: (me.period as Credit['period']) ?? null,
    paidUntil: (me.paid_until as string | null) ?? null,
    resetsAt: (me.resets_at as string | null) ?? null,
    usedPct: me.used_pct == null ? null : Number(me.used_pct),
    friend: !!me.friend,
    monthUsed: Number(me.month_usd) || 0,
  }
  if (plan !== 'dev' && plan !== 'fam') return c

  // dev and fam: own ledger in $ (paid plans cannot read it)
  const [{ data }, overview] = await Promise.all([
    supabase.from('ai_ledger').select('kind, usd'),
    plan === 'dev' ? supabase.rpc('ai_usage_overview') : Promise.resolve({ data: [] }),
  ])
  for (const r of (data ?? []) as { kind: string; usd: number }[]) {
    const v = Number(r.usd) || 0
    if (r.kind === 'topup') c.topups += v
    else { c.used += v; c.uses++ }
  }
  c.people = ((overview.data ?? []) as Record<string, unknown>[]).map((r) => ({
    userId: String(r.user_id), email: String(r.email ?? ''), monthUsd: Number(r.month_usd) || 0,
    openUsd: Number(r.open_usd) || 0, totalUsd: Number(r.total_usd) || 0, uses: Number(r.uses) || 0,
    settledAt: (r.settled_at as string | null) ?? null, isMe: !!r.is_me,
    plan: r.plan as Plan, period: (r.period as Person['period']) ?? null,
    paidUntil: (r.paid_until as string | null) ?? null,
    limitUsd: r.limit_usd == null ? null : Number(r.limit_usd), friend: !!r.friend,
  }))
  // the developer's balance subtracts everyone's use (all spend the same key)
  c.balance = c.topups - (plan === 'dev' ? c.people.reduce((a, p) => a + p.totalUsd, 0) : c.used)
  return c
}

export async function markSettled(userId: string) {
  const { error } = await supabase!.rpc('ai_mark_settled', { target: userId })
  if (error) throw error
}

export async function addTopup(usd: number) {
  const { error } = await supabase!.from('ai_ledger').insert({ kind: 'topup', usd, note: 'Aufladung' })
  if (error) throw error
}

/** developer: give an account a plan by e-mail ('none' removes the access) */
export async function setPlan(email: string, plan: 'fam' | 'friend' | PaidPlan | 'none', period: 'month' | 'year') {
  const { error } = await supabase!.rpc('ai_set_plan', { target_email: email, new_plan: plan, new_period: period })
  if (error) throw new Error(error.message.includes('unknown user') ? t('Kein Account mit dieser E-Mail', 'No account with this email') : t('Hat nicht geklappt', 'That did not work'))
}

/** green while there is enough, amber below 2 $, red below 1 $ (time to top up) */
export const creditColor = (b: number) => (b < 1 ? 'var(--danger)' : b < 2 ? '#e0a050' : 'var(--good)')
/** same idea for the share of a paid plan that is left */
export const leftColor = (left: number) => (left < 10 ? 'var(--danger)' : left < 30 ? '#e0a050' : 'var(--good)')
export const fmtUsd = (v: number) => dec(v, Math.abs(v) < 10 ? 2 : 1) + ' $'
export const fmtPct = (v: number) => `${Math.round(v)} %`

export function useCredit() {
  const [credit, setCredit] = useState<Credit | null>(null)
  const reload = () => { fetchCredit().then(setCredit).catch(() => {}) }
  useEffect(reload, [])
  // every AI call reports its cost ($) or, for paid plans, the new share used
  useEffect(() => {
    const on = (e: Event) => {
      const { usd, pct } = (e as CustomEvent<{ usd?: number; pct?: number }>).detail
      setCredit((c) => {
        if (!c) return c
        if (typeof pct === 'number') return { ...c, usedPct: pct }
        if (typeof usd === 'number') return { ...c, balance: c.balance - usd, used: c.used + usd, monthUsed: c.monthUsed + usd, uses: c.uses + 1 }
        return c
      })
    }
    window.addEventListener('vis-ai-cost', on)
    return () => window.removeEventListener('vis-ai-cost', on)
  }, [])
  return { credit, reload, setCredit }
}

/**
 * Tiny pill: paid plans see how much of the month is left, the developer the
 * estimated balance (once a top-up was entered). Friends see nothing.
 */
export function CreditPill({ credit }: { credit: Credit | null }) {
  if (!credit) return null
  if (isPaid(credit.plan) && credit.usedPct != null) {
    const left = 100 - credit.usedPct
    return (
      <span className="credit-pill num" title={t('Noch übrig diesen Monat', 'Left this month')}>
        <i style={{ background: leftColor(left) }} />
        {fmtPct(left)}
      </span>
    )
  }
  if (credit.plan !== 'dev' || credit.topups <= 0) return null
  return (
    <span className="credit-pill num" title={t('Geschätztes KI-Guthaben', 'Estimated AI balance')}>
      <i style={{ background: creditColor(credit.balance) }} />
      {fmtUsd(credit.balance)}
    </span>
  )
}
