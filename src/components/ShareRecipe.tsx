import { useEffect, useState } from 'react'
import * as fr from '../friends'
import { FrAvatar } from './Friends'
import { t } from '../i18n'
import { haptic } from '../lib'
import { sendRecipe } from '../recipeShare'
import type { Recipe } from '../types'
import { Sheet } from './ui'

/** Pick a friend to send a recipe to; they accept or decline it in Friends. */
export function ShareRecipe({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const [friends, setFriends] = useState<fr.Friend[] | null>(null)
  const [signed, setSigned] = useState(true)
  const [sent, setSent] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    fr.signedIn().then(async (s) => {
      setSigned(s)
      if (s) setFriends((await fr.loadFriends()).friends)
      else setFriends([])
    }).catch((e) => { setMsg((e as Error).message); setFriends([]) })
  }, [])
  const send = async (f: fr.Friend) => {
    setBusy(f.userId); setMsg('')
    try {
      const r = await sendRecipe(f.userId, recipe)
      if (r === 'sent') { haptic(true); setSent((s) => new Set(s).add(f.userId)) }
      else setMsg(({
        limit: t('Heute schon zu viele Rezepte geteilt.', 'Too many recipes shared today.'),
        not_friends: t('Ihr seid keine Freunde mehr.', 'You are no longer friends.'),
        invalid: t('Dieses Rezept lässt sich nicht teilen.', 'This recipe can’t be shared.'),
      } as Record<string, string>)[r] ?? r)
    } catch (e) { setMsg((e as Error).message) } finally { setBusy(null) }
  }
  return (
    <Sheet onClose={onClose}>
      <h3 style={{ marginBottom: 2 }}>{t('Rezept teilen', 'Share recipe')}</h3>
      <div className="faint" style={{ fontSize: 13, marginBottom: 12 }}>{t(`„${recipe.name}“ – dein Freund kann es annehmen oder ablehnen.`, `“${recipe.name}” – your friend can accept or decline it.`)}</div>
      {friends == null ? <div className="faint" style={{ padding: '12px 0' }}>{t('Lädt…', 'Loading…')}</div>
        : !signed ? <div className="hint"><span>{t('Melde dich an und füge Freunde hinzu (Profil › Freunde), um Rezepte zu teilen.', 'Sign in and add friends (Profile › Friends) to share recipes.')}</span></div>
        : !friends.length ? <div className="hint"><span>{t('Noch keine Freunde – unter Profil › Freunde deinen Code teilen.', 'No friends yet – share your code under Profile › Friends.')}</span></div>
        : (
          <div className="card fr-list" style={{ padding: '2px 0' }}>
            {friends.map((f) => (
              <div key={f.userId} className="fr-row share-row">
                <FrAvatar name={f.name} img={f.avatar} />
                <span className="grow"><b>{f.name}</b></span>
                {sent.has(f.userId)
                  ? <span className="faint" style={{ fontSize: 13 }}>{t('Gesendet ✓', 'Sent ✓')}</span>
                  : <button className="btn btn-chrome btn-sm" disabled={!!busy} onClick={() => send(f)}>{busy === f.userId ? '…' : t('Senden', 'Send')}</button>}
              </div>
            ))}
          </div>
        )}
      {msg && <div className="hint" style={{ color: 'var(--danger)' }}><span>{msg}</span></div>}
    </Sheet>
  )
}
