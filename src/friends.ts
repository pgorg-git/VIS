import { periodOver, type PeriodStats } from './challenges'
import { cleanFriendStats, cleanText } from './sanitize'
import { getSession, hasConsent, supabase } from './cloud'

/**
 * Friends (migration 0014): a profile is a chosen name and a 6-letter code.
 * Requests go by code; accepted friends see each other's small summary
 * (friend_stats), never an e-mail address or the actual data.
 */
export interface FriendStats {
  name: string
  weekScore: number
  weekWorkouts: number
  totalWorkouts: number
  streakWeeks: number
  /** days in a row with at least 70 % of the calorie target (0 without a phase) */
  eatStreak?: number
  rank: string
  stars: number
  achievements: number
  volumeWeek: number
  lifts: { bench?: number; squat?: number; deadlift?: number }
  lastWorkout?: string
  /** totals per week ('w:Monday') and month ('m:YYYY-MM') – the base for challenges */
  periods?: Record<string, PeriodStats>
}
export interface Friend { userId: string; name: string; since: string; stats: FriendStats | null; updatedAt: string | null; avatar?: string }
export interface Request { id: number; userId: string; name: string; incoming: boolean; at: string }
export interface FriendsData { me: { name: string; code: string } | null; friends: Friend[]; requests: Request[] }

const sb = () => supabase!

export async function signedIn() { return !!supabase && !!(await getSession()) }

export async function loadFriends(): Promise<FriendsData> {
  const s = await getSession()
  if (!supabase || !s) return { me: null, friends: [], requests: [] }
  const me = s.user.id
  const [p, f] = await Promise.all([
    sb().from('friend_profiles').select('user_id, name, code'),
    sb().from('friendships').select('id, requester, addressee, status, created_at'),
  ])
  if (p.error) throw new Error(p.error.message)
  if (f.error) throw new Error(f.error.message)
  // names and stats are written by other people: cleaned before anything shows them
  const profiles = new Map((p.data ?? []).map((x) => [x.user_id as string, { ...(x as { user_id: string; name: string; code: string }), name: cleanText(x.name, 40) || '?' }]))
  const mine = profiles.get(me)
  const rows = (f.data ?? []) as { id: number; requester: string; addressee: string; status: string; created_at: string }[]
  const friendIds = rows.filter((r) => r.status === 'accepted').map((r) => (r.requester === me ? r.addressee : r.requester))
  const st = friendIds.length ? await sb().from('friend_stats').select('user_id, stats, updated_at').in('user_id', friendIds) : { data: [], error: null }
  const av = friendIds.length ? await sb().from('friend_avatars').select('user_id, img').in('user_id', friendIds) : { data: [] }
  // pictures are written by other people: only a plain JPEG data URL is shown
  const avatars = new Map(((av.data ?? []) as { user_id: string; img: unknown }[]).filter((x) => isAvatar(x.img)).map((x) => [x.user_id, x.img as string]))
  const stats = new Map(((st.data ?? []) as { user_id: string; stats: unknown; updated_at: string }[]).map((x) => [x.user_id, { ...x, stats: cleanFriendStats(x.stats) as FriendStats | null }]))
  return {
    me: mine ? { name: mine.name, code: mine.code } : null,
    friends: rows.filter((r) => r.status === 'accepted').map((r) => {
      const id = r.requester === me ? r.addressee : r.requester
      return { userId: id, name: profiles.get(id)?.name ?? '?', since: r.created_at, stats: stats.get(id)?.stats ?? null, updatedAt: stats.get(id)?.updated_at ?? null, avatar: avatars.get(id) }
    }).sort((a, b) => (b.stats?.weekScore ?? -1) - (a.stats?.weekScore ?? -1)),
    requests: rows.filter((r) => r.status === 'pending').map((r) => {
      const incoming = r.addressee === me
      const id = incoming ? r.requester : r.addressee
      return { id: r.id, userId: id, name: profiles.get(id)?.name ?? '?', incoming, at: r.created_at }
    }),
  }
}

export async function saveProfile(name: string) {
  const { data, error } = await sb().rpc('friend_profile', { new_name: cleanText(name, 40) })
  if (error) throw new Error(error.message)
  return ((data ?? []) as { name: string; code: string }[])[0]
}
export async function sendRequest(code: string): Promise<string> {
  const { data, error } = await sb().rpc('friend_request', { friend_code: code.replace(/[^a-z0-9]/gi, '').toUpperCase() })
  if (error) throw new Error(error.message)
  return String(data)
}
export async function respond(id: number, accept: boolean) {
  const { error } = await sb().rpc('friend_respond', { request_id: id, accept })
  if (error) throw new Error(error.message)
}
export async function removeFriend(userId: string) {
  const { error } = await sb().rpc('friend_remove', { other: userId })
  if (error) throw new Error(error.message)
}

/** Publishes the own summary for friends (only when something changed). */
export async function publishStats(stats: FriendStats) {
  const s = await getSession()
  // training stats are only shared once the account agreed to the current terms
  if (!supabase || !s || !hasConsent(s)) return
  const json = JSON.stringify(stats)
  const key = 'vis.friendStats'
  try { if (localStorage.getItem(key) === json) return } catch { /* ignore */ }
  const { error } = await sb().from('friend_stats').upsert({ user_id: s.user.id, stats, updated_at: new Date().toISOString() })
  if (!error) try { localStorage.setItem(key, json) } catch { /* ignore */ }
}

export const isAvatar = (v: unknown): v is string => typeof v === 'string' && v.length < 24000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)

/** the own picture, shrunk to 96 px for friends */
async function thumb(src: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = () => reject(new Error('image'))
    i.src = src
  })
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const s = Math.min(img.naturalWidth, img.naturalHeight)
  ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 96, 96)
  return c.toDataURL('image/jpeg', 0.8)
}

/** Shares the profile picture with accepted friends (only with a friend profile; removing it deletes it). */
export async function publishAvatar(avatar: string | undefined) {
  const s = await getSession()
  if (!supabase || !s || !hasConsent(s)) return
  const key = 'vis.friendAvatar'
  const want = avatar ? await thumb(avatar).catch(() => '') : ''
  try { if ((localStorage.getItem(key) ?? '') === want) return } catch { /* ignore */ }
  if (want) {
    const p = await sb().from('friend_profiles').select('user_id').eq('user_id', s.user.id)
    if (p.error || !p.data?.length) return
  }
  const { error } = want && isAvatar(want)
    ? await sb().from('friend_avatars').upsert({ user_id: s.user.id, img: want, updated_at: new Date().toISOString() })
    : await sb().from('friend_avatars').delete().eq('user_id', s.user.id)
  if (!error) try { localStorage.setItem(key, want) } catch { /* ignore */ }
}

/** Number of open incoming requests (badge on the friends button). */
export async function incomingCount(): Promise<number> {
  const s = await getSession()
  if (!supabase || !s) return 0
  const [f, c, r] = await Promise.all([
    sb().from('friendships').select('id', { count: 'exact', head: true }).eq('addressee', s.user.id).eq('status', 'pending'),
    sb().from('friend_challenges').select('period_key').eq('opponent', s.user.id).eq('status', 'pending'),
    sb().from('recipe_shares').select('id', { count: 'exact', head: true }).eq('receiver', s.user.id),
  ])
  return (f.count ?? 0) + ((c.data ?? []) as { period_key: string }[]).filter((x) => !periodOver(x.period_key)).length + (r.count ?? 0)
}
