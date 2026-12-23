import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { rankFor } from '../achievements'
import * as ch from '../challenges'
import * as fr from '../friends'
import * as rs from '../recipeShare'
import { recipeTotal } from '../nutrition'
import { t } from '../i18n'
import { fmtInt, haptic, weekKey } from '../lib'
import { useStore } from '../store'
import { eatStreak } from '../screens/Nutrition'
import { useAchievements } from '../screens/Profile'
import { useWeekScore } from './WeeklyReport'
import { Aurora, Icon, Sheet } from './ui'
import { Seg } from './glass'

/** The own summary friends see; published in the background (App). */
export function useMyFriendStats(): fr.FriendStats {
  const store = useStore()
  const week = useWeekScore(0)
  const ach = useAchievements()
  const chKeys = useSyncExternalStore(ch.onChallengeKeys, ch.getChallengeKeys)
  return useMemo(() => {
    const done = store.workouts.filter((w) => w.status === 'done')
    // weeks in a row with at least one workout (this week counts once trained)
    const weeks = new Set(done.map((w) => weekKey(w.startedAt.slice(0, 10))))
    let streak = 0
    const d = new Date()
    if (!weeks.has(weekKey(d.toISOString().slice(0, 10)))) d.setDate(d.getDate() - 7)
    while (weeks.has(weekKey(d.toISOString().slice(0, 10)))) { streak++; d.setDate(d.getDate() - 7) }
    // best estimated 1RM of the big three (barbell or machine variants, never assisted)
    const best = (re: RegExp) => {
      let b = 0
      for (const [id, st] of store.progress.state) if (re.test(id) && !/assist/.test(id)) b = Math.max(b, st.bestE)
      return b ? Math.round(b) : undefined
    }
    const stars = ach.reduce((n, a) => n + a.stars, 0)
    const eat = eatStreak(store.foodLog, store.phases)
    const periods = Object.fromEntries([...new Set([...ch.publishedKeys(), ...chKeys])].map((k) => [k, ch.periodStats(k, store.workouts, store.progress.byId, store.weights, store.phases, store.foodLog)]))
    return {
      name: store.settings.name ?? '',
      weekScore: week.score, weekWorkouts: week.workouts, totalWorkouts: done.length, streakWeeks: streak, eatStreak: eat.hasTarget ? eat.days : 0,
      rank: rankFor(stars).name, stars, achievements: ach.filter((a) => a.stars > 0).length,
      volumeWeek: Math.round(week.volume),
      lifts: { bench: best(/bench-press/), squat: best(/squat/), deadlift: best(/deadlift/) },
      lastWorkout: done[done.length - 1]?.startedAt.slice(0, 10),
      periods,
    }
  }, [store.workouts, store.foodLog, store.phases, store.weights, store.progress, store.settings.name, week, ach, chKeys])
}

/** Publishes the summary after changes (signed in with a friend profile only). */
export function FriendsSync() {
  const stats = useMyFriendStats()
  const avatar = useStore().settings.avatar
  // which challenges are running (a friend may have accepted one): their numbers are published too
  useEffect(() => {
    const check = () => { if (!document.hidden) ch.loadChallenges().catch(() => {}) }
    const id = setTimeout(check, 1500)
    document.addEventListener('visibilitychange', check)
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', check) }
  }, [])
  useEffect(() => {
    const id = setTimeout(() => { fr.publishAvatar(avatar).catch(() => {}) }, 5000)
    return () => clearTimeout(id)
  }, [avatar])
  useEffect(() => {
    const id = setTimeout(() => { fr.publishStats(stats).catch(() => {}) }, 4000)
    return () => clearTimeout(id)
  }, [stats])
  return null
}

/** A friend's picture, or the first letter of the name */
export function FrAvatar({ name, img, big }: { name: string; img?: string; big?: boolean }) {
  return (
    <span className={'fr-avatar' + (big ? ' big' : '') + (img ? ' pic' : '')}>
      {img ? <img src={img} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** Button in the profile header with a dot for open requests. */
export function FriendsButton() {
  const [open, setOpen] = useState(false)
  const [badge, setBadge] = useState(0)
  useEffect(() => { fr.incomingCount().then(setBadge).catch(() => {}) }, [open])
  return (
    <>
      <button className="icon-btn friends-btn" onClick={() => { haptic(); setOpen(true) }} aria-label={t('Freunde', 'Friends')} style={{ width: 44, height: 44 }}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="9" cy="8" r="3.4" /><path d="M2.8 19.5c.6-3.3 3.1-5.3 6.2-5.3s5.6 2 6.2 5.3" /><path d="M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.6 14.4c2 .6 3.3 2.3 3.6 5.1" />
        </svg>
        {badge > 0 && <i className="friends-dot">{badge}</i>}
      </button>
      {open && <Friends onClose={() => setOpen(false)} />}
    </>
  )
}

function Friends({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const mine = useMyFriendStats()
  const [data, setData] = useState<fr.FriendsData | null>(null)
  const [signed, setSigned] = useState<boolean | null>(null)
  const [err, setErr] = useState('')
  const [name, setName] = useState(store.settings.name ?? '')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [cmp, setCmp] = useState<fr.Friend | null>(null)
  const [challenges, setChallenges] = useState<ch.Challenge[]>([])
  const [shares, setShares] = useState<rs.RecipeShare[]>([])
  const [me, setMe] = useState<string | null>(null)
  // new challenge sheet: true = pick a friend there, or a friend preselected
  const [newCh, setNewCh] = useState<fr.Friend | true | null>(null)

  const load = useCallback(async () => {
    try {
      const s = await fr.signedIn()
      setSigned(s)
      if (s) {
        const [d, c, id, sh] = await Promise.all([fr.loadFriends(), ch.loadChallenges().catch(() => []), ch.myId(), rs.loadShares().catch(() => [])])
        setData(d)
        setChallenges(c)
        setShares(sh)
        setMe(id)
      }
    } catch (e) { setErr((e as Error).message) }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); await load() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const createProfile = () => run(async () => {
    await fr.saveProfile(name || t('Sportler', 'Athlete'))
    fr.publishStats({ ...mine, name: name || mine.name }).catch(() => {})
  })
  const request = () => run(async () => {
    const r = await fr.sendRequest(code)
    setMsg({
      sent: t('Anfrage gesendet ✓', 'Request sent ✓'), accepted: t('Ihr seid jetzt Freunde ✓', 'You are friends now ✓'),
      unknown: t('Diesen Code gibt es nicht.', 'That code does not exist.'), self: t('Das ist dein eigener Code.', 'That is your own code.'),
      exists: t('Anfrage läuft schon.', 'Request already sent.'), limit: t('Heute schon zu viele Anfragen.', 'Too many requests today.'),
      no_profile: t('Leg zuerst deinen Namen an.', 'Set your name first.'),
    }[r] ?? r)
    if (r === 'sent' || r === 'accepted') { setCode(''); haptic(true) }
  })
  const share = async () => {
    if (!data?.me) return
    const text = t(`Füg mich in VIS als Freund hinzu – mein Code: ${data.me.code}`, `Add me as a friend in VIS – my code: ${data.me.code}`)
    try {
      if (navigator.share) await navigator.share({ text })
      else { await navigator.clipboard.writeText(data.me.code); setMsg(t('Code kopiert ✓', 'Code copied ✓')) }
    } catch { /* cancelled */ }
  }

  const incoming = data?.requests.filter((r) => r.incoming) ?? []
  const outgoing = data?.requests.filter((r) => !r.incoming) ?? []

  return createPortal(
    <div className="fullsheet friends">
      <div className="fullsheet-head">
        <button className="icon-btn" onClick={onClose} aria-label={t('Schließen', 'Close')}><Icon.back /></button>
        <div className="grow" style={{ fontWeight: 700, fontSize: 18 }}>{t('Freunde', 'Friends')}</div>
      </div>
      <div className="fullsheet-body">
        {signed === false && (
          <div className="card fr-empty">
            <b>{t('Für Freunde brauchst du ein Konto', 'Friends need an account')}</b>
            <span className="faint">{t('Melde dich unter Profil › Einstellungen › Cloud an – dann kannst du Freunde hinzufügen und euch vergleichen.', 'Sign in under Profile › Settings › Cloud – then you can add friends and compare.')}</span>
          </div>
        )}
        {signed && data && !data.me && (
          <div className="card fr-setup">
            <b>{t('Wie sollen dich Freunde sehen?', 'How should friends see you?')}</b>
            <span className="faint">{t('Nur dieser Name und dein Fortschritt sind für Freunde sichtbar – nie deine E-Mail.', 'Friends only see this name and your progress – never your e-mail.')}</span>
            <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('Dein Name', 'Your name')} />
            <button className="btn btn-chrome btn-block" disabled={busy || !name.trim()} onClick={createProfile}>{t('Freundescode erstellen', 'Create friend code')}</button>
          </div>
        )}
        {data?.me && (
          <>
            <div className="card fr-code">
              <span className="eyebrow" style={{ margin: 0 }}>{t('Dein Freundescode', 'Your friend code')}</span>
              <b className="num">{data.me.code}</b>
              <button className="btn btn-ghost btn-sm" onClick={share}>{t('Teilen', 'Share')}</button>
            </div>
            <form className="fr-add" onSubmit={(e) => { e.preventDefault(); if (code.trim()) request() }}>
              <input className="input" value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('Code eines Freundes', 'A friend’s code')} autoCapitalize="characters" />
              <button className="btn btn-chrome" disabled={busy || code.trim().length < 6}>{t('Anfragen', 'Request')}</button>
            </form>
            {msg && <div className="hint" style={{ marginTop: 8 }}><span>{msg}</span></div>}

            {incoming.length > 0 && (
              <>
                <div className="section-title"><h2>{t('Anfragen', 'Requests')}</h2></div>
                {incoming.map((r) => (
                  <div key={r.id} className="card fr-req">
                    <FrAvatar name={r.name} />
                    <b className="grow">{r.name}</b>
                    <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => fr.respond(r.id, false))}>{t('Ablehnen', 'Decline')}</button>
                    <button className="btn btn-chrome btn-sm" disabled={busy} onClick={() => run(() => fr.respond(r.id, true))}>{t('Annehmen', 'Accept')}</button>
                  </div>
                ))}
              </>
            )}

            {shares.some((x) => x.receiver === me) && (
              <>
                <div className="section-title"><h2>{t('Rezepte für dich', 'Recipes for you')}</h2></div>
                {shares.filter((x) => x.receiver === me).map((x) => {
                  const sender = data.friends.find((f) => f.userId === x.sender)
                  const from = sender?.name ?? '?'
                  return (
                    <div key={x.id} className="card fr-share">
                      <div className="fr-share-top">
                        <FrAvatar name={from} img={sender?.avatar} />
                        <div className="grow">
                          <b>{x.recipe.name}</b>
                          <small className="faint">{t(`von ${from}`, `from ${from}`)} · {x.recipe.items.length} {t('Zutaten', 'ingredients')} · {fmtInt(recipeTotal(x.recipe).kcal)} kcal</small>
                        </div>
                      </div>
                      <div className="fr-share-items faint">{x.recipe.items.map((i) => i.food.name).join(' · ')}</div>
                      <div className="fr-share-btns">
                        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => rs.shareDone(x.id))}>{t('Ablehnen', 'Decline')}</button>
                        <button className="btn btn-chrome btn-sm" disabled={busy} onClick={() => run(async () => {
                          store.saveRecipe(x.recipe)
                          await rs.shareDone(x.id)
                          haptic(true)
                          setMsg(t(`„${x.recipe.name}“ ist jetzt bei deinen Rezepten ✓`, `“${x.recipe.name}” is now in your recipes ✓`))
                        })}>{t('Annehmen', 'Accept')}</button>
                      </div>
                    </div>
                  )
                })}
              </>
            )}

            {data.friends.length > 0 && (
              <>
                <div className="section-title">
                  <h2>{t('Challenges', 'Challenges')}</h2>
                  <button className="link" onClick={() => { haptic(); setNewCh(true) }}>{t('+ Neue', '+ New')}</button>
                </div>
                <ChallengeList
                  list={challenges} me={me} mine={mine} friends={data.friends} busy={busy}
                  onRespond={(c, ok) => run(() => ch.respondChallenge(c.id, ok))}
                  onCancel={(c) => run(() => ch.cancelChallenge(c.id))}
                  onNew={() => setNewCh(true)}
                />
              </>
            )}

            <div className="section-title"><h2>{t('Rangliste dieser Woche', 'This week’s ranking')}</h2></div>
            <div className="card fr-list">
              {[{ userId: 'me', name: t('Du', 'You'), stats: mine, since: '', updatedAt: null, avatar: store.settings.avatar } as fr.Friend, ...(data.friends)]
                .sort((a, b) => (b.stats?.weekScore ?? -1) - (a.stats?.weekScore ?? -1))
                .map((f, i) => (
                  <button key={f.userId} className={'fr-row' + (f.userId === 'me' ? ' me' : '') + (i === 0 && (f.stats?.weekScore ?? 0) > 0 ? ' lead aurora-host' : '')} disabled={f.userId === 'me'} onClick={() => setCmp(f)}>
                    {i === 0 && (f.stats?.weekScore ?? 0) > 0 && <Aurora strength={0.7} />}
                    <span className="fr-pos num">{i + 1}</span>
                    <FrAvatar name={f.name} img={f.avatar} />
                    <span className="grow">
                      <b>{f.name}</b>
                      <small className="faint">
                        {f.stats ? `${f.stats.rank} · ${f.stats.weekWorkouts} ${t('Workouts', 'workouts')}` : t('noch keine Daten', 'no data yet')}
                        {!!f.stats?.eatStreak && <span className="fr-eat"><Flame />{f.stats.eatStreak}</span>}
                      </small>
                    </span>
                    <span className="fr-score num">{f.stats?.weekScore ?? '–'}</span>
                  </button>
                ))}
              {!data.friends.length && <div className="faint" style={{ fontSize: 13, padding: '10px 4px' }}>{t('Noch keine Freunde – teil deinen Code oder gib den eines Freundes ein.', 'No friends yet – share your code or enter a friend’s.')}</div>}
            </div>
            {outgoing.length > 0 && <div className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>{t('Wartet auf Antwort', 'Waiting for an answer')}: {outgoing.map((r) => r.name).join(', ')}</div>}
            {shares.filter((x) => x.sender === me).map((x) => (
              <div key={x.id} className="faint fr-share-out">
                {t(`Rezept „${x.recipe.name}“ an ${data.friends.find((f) => f.userId === x.receiver)?.name ?? '?'} – wartet`, `Recipe “${x.recipe.name}” to ${data.friends.find((f) => f.userId === x.receiver)?.name ?? '?'} – waiting`)}
                <button className="link" disabled={busy} onClick={() => run(() => rs.shareDone(x.id))}>{t('Zurückziehen', 'Withdraw')}</button>
              </div>
            ))}
          </>
        )}
        {err && <div className="hint" style={{ color: 'var(--danger)', marginTop: 10 }}><span>{err}</span></div>}
      </div>
      {cmp && <Compare me={mine} friend={cmp} onClose={() => setCmp(null)} onChallenge={() => { setNewCh(cmp); setCmp(null) }} onRemove={() => run(async () => { await fr.removeFriend(cmp.userId); setCmp(null) })} />}
      {newCh && data && (
        <NewChallenge
          friends={data.friends} preset={newCh === true ? null : newCh}
          onClose={() => setNewCh(null)}
          onCreate={async (f, metric, period) => {
            const r = await ch.createChallenge(f.userId, metric, period)
            if (r === 'sent') { haptic(true); setNewCh(null); await load(); return null }
            return ({
              exists: t('Diese Challenge läuft schon.', 'This challenge is already on.'),
              limit: t('Heute schon zu viele Challenges.', 'Too many challenges today.'),
              not_friends: t('Ihr seid keine Freunde mehr.', 'You are no longer friends.'),
            } as Record<string, string>)[r] ?? r
          }}
        />
      )}
    </div>,
    document.body,
  )
}

function Compare({ me, friend, onClose, onRemove, onChallenge }: { me: fr.FriendStats; friend: fr.Friend; onClose: () => void; onRemove: () => void; onChallenge: () => void }) {
  const myAvatar = useStore().settings.avatar
  const o = friend.stats
  const [sure, setSure] = useState(false)
  const [kind, setKind] = useState<ch.PeriodKind>('week')
  const key = ch.periodKey(kind)
  const pa = me.periods?.[key], pb = o?.periods?.[key]
  const rows: [string, number | undefined, number | undefined, (v: number) => string][] = [
    [t('Wochen-Serie', 'Week streak'), me.streakWeeks, o?.streakWeeks, String],
    [t('Ess-Streak', 'Eating streak'), me.eatStreak, o?.eatStreak, (v) => `${v} ${t('Tage', 'days')}`],
    [t('Workouts gesamt', 'Total workouts'), me.totalWorkouts, o?.totalWorkouts, String],
    [t('Sterne', 'Stars'), me.stars, o?.stars, String],
    [t('Bankdrücken 1RM', 'Bench 1RM'), me.lifts.bench, o?.lifts.bench, (v) => `${v} kg`],
    [t('Kniebeuge 1RM', 'Squat 1RM'), me.lifts.squat, o?.lifts.squat, (v) => `${v} kg`],
    [t('Kreuzheben 1RM', 'Deadlift 1RM'), me.lifts.deadlift, o?.lifts.deadlift, (v) => `${v} kg`],
  ]
  return (
    <Sheet onClose={onClose}>
      <div className="fr-vs">
        <div><FrAvatar big name={me.name || t('Du', 'You')} img={myAvatar} /><b>{t('Du', 'You')}</b><small className="faint">{me.rank}</small></div>
        <span className="fr-vs-mid">vs</span>
        <div><FrAvatar big name={friend.name} img={friend.avatar} /><b>{friend.name}</b><small className="faint">{o?.rank ?? '–'}</small></div>
      </div>
      <Seg className="fr-period" label={t('Zeitraum', 'Period')} value={kind} onChange={setKind}
        options={[{ value: 'week', label: t('Diese Woche', 'This week') }, { value: 'month', label: t('Dieser Monat', 'This month') }]} />
      <div className="fr-cmp">
        {ch.METRICS.map((m) => {
          const a = ch.metricValue(pa, m.id), b = ch.metricValue(pb, m.id)
          return (
            <div key={m.id} className="fr-cmp-row">
              <b className={'num' + (ch.leader(a, b, m.id) > 0 ? ' win' : '')}>{ch.fmtMetric(m.id, a)}</b>
              <span>{m.label()}</span>
              <b className={'num' + (ch.leader(a, b, m.id) < 0 ? ' win' : '')}>{ch.fmtMetric(m.id, b)}</b>
            </div>
          )
        })}
      </div>
      {o && !pb && <p className="faint" style={{ fontSize: 12.5, textAlign: 'center', margin: '8px 0 0' }}>{t(`${friend.name} braucht ein App-Update, damit Woche und Monat hier erscheinen.`, `${friend.name} needs an app update for week and month to show here.`)}</p>}
      <button className="btn btn-chrome btn-block" style={{ marginTop: 14 }} onClick={onChallenge}>{t(`${friend.name} herausfordern`, `Challenge ${friend.name}`)}</button>
      <div className="eyebrow" style={{ margin: '20px 0 4px', textAlign: 'center' }}>{t('Gesamt', 'Overall')}</div>
      <div className="fr-cmp">
        {rows.filter(([, a, b]) => a != null || b != null).map(([label, a, b, f]) => (
          <div key={label} className="fr-cmp-row">
            <b className={'num' + (a != null && b != null && a > b ? ' win' : '')}>{a != null ? f(a) : '–'}</b>
            <span>{label}</span>
            <b className={'num' + (a != null && b != null && b > a ? ' win' : '')}>{b != null ? f(b) : '–'}</b>
          </div>
        ))}
      </div>
      {!o && <p className="faint" style={{ fontSize: 13, textAlign: 'center' }}>{t(`${friend.name} hat noch keine Daten geteilt.`, `${friend.name} hasn’t shared any data yet.`)}</p>}
      <button className="btn btn-ghost btn-block" style={{ marginTop: 14, color: sure ? 'var(--danger)' : undefined }} onClick={() => (sure ? onRemove() : setSure(true))}>
        {sure ? t('Wirklich entfernen?', 'Really remove?') : t('Freund entfernen', 'Remove friend')}
      </button>
    </Sheet>
  )
}

/** the same small flame as the eating streak on the nutrition page */
function Flame() {
  return <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M12 2.5c.6 3.2 4.8 5.6 4.8 10.4A4.8 4.8 0 0 1 12 17.7a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2.1-4.6.2 1.5.9 2.6 2 3.1C10.8 8.7 11.2 5.3 12 2.5Z" fill="currentColor" /></svg>
}

// ---------------------------------------------------------------- challenges

function ChallengeList({ list, me, mine, friends, busy, onRespond, onCancel, onNew }: {
  list: ch.Challenge[]; me: string | null; mine: fr.FriendStats; friends: fr.Friend[]; busy: boolean
  onRespond: (c: ch.Challenge, accept: boolean) => void; onCancel: (c: ch.Challenge) => void; onNew: () => void
}) {
  const byId = new Map(friends.map((f) => [f.userId, f]))
  // incoming first, then running, then waiting, then finished (last 6)
  const rank = (c: ch.Challenge) => (c.status === 'pending' && c.opponent === me ? 0 : ch.periodOver(c.periodKey) ? 3 : c.status === 'active' ? 1 : 2)
  const shown = list
    .filter((c) => byId.has(c.creator === me ? c.opponent : c.creator))
    .sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))
    .filter((c, i, all) => rank(c) < 3 || all.slice(0, i).filter((x) => rank(x) === 3).length < 6)
  if (!shown.length) {
    return (
      <button className="card fr-ch-empty" onClick={onNew}>
        <b>{t('Fordere einen Freund heraus', 'Challenge a friend')}</b>
        <span className="faint">{t('Eine Woche oder einen Monat lang: mehr Gym-Besuche, mehr Rekorde, mehr Fortschritt oder der bessere Score.', 'For a week or a month: more gym visits, more records, more progress or the better score.')}</span>
      </button>
    )
  }
  return (
    <div className="fr-ch-list">
      {shown.map((c) => {
        const other = byId.get(c.creator === me ? c.opponent : c.creator)!
        return <ChallengeCard key={c.id} c={c} me={me} mine={mine} other={other} busy={busy} onRespond={onRespond} onCancel={onCancel} />
      })}
    </div>
  )
}

function ChallengeCard({ c, me, mine, other, busy, onRespond, onCancel }: {
  c: ch.Challenge; me: string | null; mine: fr.FriendStats; other: fr.Friend; busy: boolean
  onRespond: (c: ch.Challenge, accept: boolean) => void; onCancel: (c: ch.Challenge) => void
}) {
  const myAvatar = useStore().settings.avatar
  const low = ch.lowerWins(c.metric)
  // a missing number counts as 0 – except where the smaller number wins (no data must not win)
  const a = ch.metricValue(mine.periods?.[c.periodKey], c.metric) ?? (low ? undefined : 0)
  const b = ch.metricValue(other.stats?.periods?.[c.periodKey], c.metric)
  const over = ch.periodOver(c.periodKey)
  const incoming = c.status === 'pending' && c.opponent === me
  const waiting = c.status === 'pending' && c.creator === me
  const lead = ch.leader(a, low ? b : b ?? 0, c.metric)
  const left = ch.daysLeft(c.periodKey)
  const total = (a ?? 0) + (b ?? 0)
  // smaller wins: my share grows with the other's gap; no own number shows an empty bar
  const share = low ? (a == null ? 0 : b == null ? 1 : total > 0 ? b / total : 0.5) : total > 0 ? (a ?? 0) / total : 0.5
  let pill: string, tone = ''
  if (incoming) { pill = t('Neu', 'New'); tone = ' new' }
  else if (waiting) pill = t('Wartet', 'Waiting')
  else if (over) { pill = lead > 0 ? t('Gewonnen', 'Won') : lead < 0 ? t('Verloren', 'Lost') : t('Unentschieden', 'Draw'); tone = lead > 0 ? ' won' : lead < 0 ? ' lost' : '' }
  else pill = left <= 1 ? t('Letzter Tag', 'Last day') : t(`Noch ${left} Tage`, `${left} days left`)
  const finishedWin = over && !c.status.startsWith('p') && lead > 0
  return (
    <div className={'card fr-ch' + (finishedWin ? ' aurora-host' : '') + (over ? ' over' : '')}>
      {finishedWin && <Aurora strength={0.55} />}
      <div className="fr-ch-top">
        <span className="fr-ch-metric">{ch.metricLabel(c.metric)}</span>
        <span className="faint">{incoming || waiting ? t(`bis ${ch.lastDay(c.periodKey)}`, `until ${ch.lastDay(c.periodKey)}`) : ch.periodLabel(c.periodKey)}</span>
        <span className={'fr-ch-pill' + tone}>{pill}</span>
      </div>
      <div className="fr-ch-duel">
        <div className="fr-ch-side">
          <FrAvatar name={mine.name || t('Du', 'You')} img={myAvatar} />
          <span>{t('Du', 'You')}</span>
        </div>
        <div className="fr-ch-score num">
          {incoming || waiting ? <i>vs</i> : <>
            <b className={lead > 0 ? 'win' : ''}>{ch.fmtMetric(c.metric, a, true)}</b>
            <i>:</i>
            <b className={lead < 0 ? 'win' : ''}>{ch.fmtMetric(c.metric, b, true)}</b>
          </>}
        </div>
        <div className="fr-ch-side right">
          <FrAvatar name={other.name} img={other.avatar} />
          <span>{other.name}</span>
        </div>
      </div>
      {!incoming && !waiting && (
        <div className="fr-ch-bar"><i style={{ width: `${Math.round(share * 100)}%` }} /></div>
      )}
      {incoming && (
        <div className="fr-ch-actions">
          <span className="faint">{t('Startet, sobald du annimmst', 'Starts once you accept')}</span>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onRespond(c, false)}>{t('Ablehnen', 'Decline')}</button>
          <button className="btn btn-chrome btn-sm" disabled={busy} onClick={() => onRespond(c, true)}>{t('Annehmen', 'Accept')}</button>
        </div>
      )}
      {waiting && (
        <div className="fr-ch-actions">
          <span className="faint">{t(`Startet, sobald ${other.name} annimmt`, `Starts once ${other.name} accepts`)}</span>
          <button className="link" disabled={busy} onClick={() => onCancel(c)}>{t('Zurückziehen', 'Withdraw')}</button>
        </div>
      )}
      {over && !c.status.startsWith('p') && (
        <div className="fr-ch-actions">
          <span className="faint">{lead > 0 ? t('Stark – Sieg geht an dich.', 'Strong – the win is yours.') : lead < 0 ? t(`${other.name} war diesmal vorne.`, `${other.name} was ahead this time.`) : t('Gleichstand.', 'All square.')}</span>
          <button className="link" disabled={busy} onClick={() => onCancel(c)}>{t('Entfernen', 'Remove')}</button>
        </div>
      )}
    </div>
  )
}

function NewChallenge({ friends, preset, onClose, onCreate }: {
  friends: fr.Friend[]; preset: fr.Friend | null
  onClose: () => void; onCreate: (f: fr.Friend, m: ch.Metric, p: ch.PeriodKind) => Promise<string | null>
}) {
  const [friend, setFriend] = useState<fr.Friend | null>(preset ?? (friends.length === 1 ? friends[0] : null))
  const [metric, setMetric] = useState<ch.Metric>('workouts')
  const [period, setPeriod] = useState<ch.PeriodKind>('week')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const key = ch.periodKey(period)
  const go = async () => {
    if (!friend) return
    setBusy(true); setErr('')
    try { const e = await onCreate(friend, metric, period); if (e) setErr(e) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Sheet onClose={onClose}>
      <h3>{t('Neue Challenge', 'New challenge')}</h3>
      <div className="eyebrow" style={{ margin: '14px 0 8px' }}>{t('Gegen', 'Against')}</div>
      <div className="fr-pick">
        {friends.map((f) => (
          <button key={f.userId} className={'fr-pick-item' + (friend?.userId === f.userId ? ' on' : '')} onClick={() => { haptic(); setFriend(f) }}>
            <FrAvatar name={f.name} img={f.avatar} />
            <span>{f.name}</span>
          </button>
        ))}
      </div>
      <div className="eyebrow" style={{ margin: '16px 0 8px' }}>{t('Disziplin', 'Discipline')}</div>
      <div className="fr-metrics">
        {ch.METRICS.map((m) => (
          <button key={m.id} className={'fr-metric' + (metric === m.id ? ' on' : '')} onClick={() => { haptic(); setMetric(m.id) }}>
            <b>{m.label()}</b>
            <span>{m.hint()}</span>
          </button>
        ))}
      </div>
      <div className="eyebrow" style={{ margin: '16px 0 8px' }}>{t('Zeitraum', 'Period')}</div>
      <Seg label={t('Zeitraum', 'Period')} value={period} onChange={setPeriod}
        options={[{ value: 'week', label: t('Diese Woche', 'This week') }, { value: 'month', label: t('Dieser Monat', 'This month') }]} />
      <div className="fr-ch-now faint">
        {friend ? t(`Startet an dem Tag, an dem ${friend.name} annimmt`, `Starts on the day ${friend.name} accepts`) : t('Startet an dem Tag, an dem dein Freund annimmt', 'Starts on the day your friend accepts')}
        {' · '}{t(`läuft bis ${ch.lastDay(key)}`, `runs until ${ch.lastDay(key)}`)}
      </div>
      {err && <div className="hint" style={{ color: 'var(--danger)' }}><span>{err}</span></div>}
      <button className="btn btn-chrome btn-block" style={{ marginTop: 16 }} disabled={!friend || busy} onClick={go}>
        {friend ? t(`${friend.name} herausfordern`, `Challenge ${friend.name}`) : t('Freund wählen', 'Pick a friend')}
      </button>
    </Sheet>
  )
}

