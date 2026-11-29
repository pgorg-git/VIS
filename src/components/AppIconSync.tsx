import { useEffect } from 'react'
import { applyAppIcon, nativeIcons } from '../appIcons'
import { useStore } from '../store'
import { usePlan } from './AiCredit'

/**
 * Keeps the chosen app icon in line with the plan: on the web the tab / home-screen
 * picture is set on every start; once a plan has ended the standard icon returns
 * (the choice is a Solo / Ultra perk).
 */
export function AppIconSync() {
  const store = useStore()
  const plan = usePlan()
  const id = store.settings.appIcon ?? 'default'
  const known = plan !== undefined
  const paid = !!(plan?.plan && plan.active)
  useEffect(() => {
    if (id === 'default') return
    if (known && !paid) {
      applyAppIcon('default').catch(() => {})
      store.saveSettings({ ...store.settings, appIcon: 'default' })
      return
    }
    // the apps keep the launcher icon themselves; the web page sets its links each start
    if (!nativeIcons()) applyAppIcon(id).catch(() => {})
  }, [id, known, paid]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
