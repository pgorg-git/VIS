import { useEffect, useRef } from 'react'
import { healthKind, healthSettings, syncHealth } from '../health'
import { useStore } from '../store'

/**
 * Runs the health-app sync (health.ts) in the iOS / Android app: on start, when
 * the app comes back (at most every 2 minutes), when it is switched on, and 20 s
 * after weights, food or workouts changed. Renders nothing.
 */
export function HealthSync() {
  const store = useStore()
  const latest = useRef(store)
  latest.current = store
  const last = useRef(0)

  useEffect(() => {
    if (!healthKind()) return
    const go = (force = false) => {
      if (!healthSettings().on) return
      if (!force && Date.now() - last.current < 120000) return
      last.current = Date.now()
      const s = latest.current
      syncHealth({ weights: s.weights, workouts: s.workouts, foodLog: s.foodLog, settings: s.settings, saveWeight: s.saveWeight })
        .catch(() => { /* permission missing or offline – next time */ })
    }
    go(true)
    const onShow = () => document.visibilityState === 'visible' && go()
    const onToggle = () => go(true)
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('vis-health-sync', onToggle)
    return () => {
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('vis-health-sync', onToggle)
    }
  }, [])

  // write changes back shortly after they happen
  const { weights, foodLog, workouts } = store
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (!healthKind() || !healthSettings().on) return
    const id = setTimeout(() => window.dispatchEvent(new CustomEvent('vis-health-sync')), 20000)
    return () => clearTimeout(id)
  }, [weights, foodLog, workouts])

  return null
}
