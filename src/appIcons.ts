import { Capacitor, registerPlugin } from '@capacitor/core'
import { t } from './i18n'

/**
 * Choosable app icons (a Solo / Ultra perk). The pictures are rendered by
 * scripts/icon/variants.html; the ids must match it, AppIconPlugin.java (Android)
 * and the alternate icons on iOS.
 */
export type AppIconId = 'default' | 'graphite' | 'classic' | 'emerald' | 'barbell' | 'noir' | 'aurora' | 'chrome'
  | 'ocean' | 'violet' | 'ember' | 'gold' | 'rose'

// "default" is the Aurora look (since Dec 2026); the old grey standard is "graphite".
// 'aurora' is still a valid id (same picture as the standard) but no longer offered.
export const APP_ICONS: { id: AppIconId; name: () => string }[] = [
  { id: 'default', name: () => t('Aurora', 'Aurora') },
  { id: 'ocean', name: () => t('Ozean', 'Ocean') },
  { id: 'violet', name: () => t('Violett', 'Violet') },
  { id: 'rose', name: () => t('Rosé', 'Rosé') },
  { id: 'ember', name: () => t('Glut', 'Ember') },
  { id: 'gold', name: () => 'Gold' },
  { id: 'graphite', name: () => t('Graphit', 'Graphite') },
  { id: 'classic', name: () => t('Klassik', 'Classic') },
  { id: 'emerald', name: () => t('Smaragd', 'Emerald') },
  { id: 'barbell', name: () => t('Hantel', 'Barbell') },
  { id: 'noir', name: () => 'Noir' },
  { id: 'chrome', name: () => 'Chrome' },
]

export const iconSrc = (id: AppIconId, small = false) => `${import.meta.env.BASE_URL}app-icons/${id}${small ? '-64' : ''}.png`

interface AppIconPlugin { set(o: { id: AppIconId }): Promise<void> }
const native = Capacitor.isNativePlatform() ? registerPlugin<AppIconPlugin>('AppIcon') : null

/** true where the home-screen icon really changes (the Android and iOS apps) */
export const nativeIcons = () => !!native

/**
 * Applies the icon: in the apps the launcher icon itself; on the web the tab icon
 * and the picture iOS takes the next time VIS is added to the home screen.
 */
export async function applyAppIcon(id: AppIconId) {
  if (native) {
    await native.set({ id })
    return
  }
  const set = (rel: string, href: string) => {
    const el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
    if (el) el.href = href
  }
  if (id === 'default' || id === 'aurora') {
    set('icon', `${import.meta.env.BASE_URL}favicon-64-v5.png`)
    set('apple-touch-icon', `${import.meta.env.BASE_URL}apple-touch-icon-v5.png`)
  } else {
    set('icon', iconSrc(id, true))
    set('apple-touch-icon', iconSrc(id))
  }
}
