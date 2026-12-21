import { getSession, supabase } from './cloud'
import { uid } from './lib'
import { cleanText, num } from './sanitize'
import type { Food, Recipe } from './types'

/**
 * Recipes shared between friends (migration 0027): the sender puts a copy on the
 * server, the friend accepts (saved as a new recipe in their app) or declines.
 * Either answer removes the copy. Everything that comes in is cleaned first.
 */

export interface RecipeShare { id: number; sender: string; receiver: string; recipe: Recipe; at: string }

const sb = () => supabase!

/** the copy that goes out: only what a recipe needs */
const outgoing = (r: Recipe) => ({
  name: r.name.slice(0, 80),
  ...(r.cookedWeight ? { cookedWeight: r.cookedWeight } : {}),
  items: r.items.slice(0, 80).map((i) => ({
    grams: i.grams,
    food: { name: i.food.name, ...(i.food.brand ? { brand: i.food.brand } : {}), kcal: i.food.kcal, p: i.food.p, c: i.food.c, f: i.food.f, source: i.food.source, ...(i.food.barcode ? { barcode: i.food.barcode } : {}) },
  })),
})

/** a received recipe, written by someone else: cleaned, with new ids */
export function cleanShared(v: unknown): Recipe | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const name = cleanText(o.name, 80)
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 80).flatMap((x) => {
    const it = x as { grams?: unknown; food?: Record<string, unknown> }
    const f = it?.food
    const grams = num(it?.grams, 0.1, 10000, null)
    if (!f || grams == null) return []
    const food: Food = {
      id: 'c-' + uid(), name: cleanText(f.name, 80) || '?', source: 'custom',
      kcal: num(f.kcal, 0, 1000) ?? 0, p: num(f.p, 0, 100) ?? 0, c: num(f.c, 0, 100) ?? 0, f: num(f.f, 0, 100) ?? 0,
      ...(f.brand ? { brand: cleanText(f.brand, 60) } : {}),
    }
    return [{ food, grams }]
  })
  if (!name || !items.length) return null
  const cooked = num(o.cookedWeight, 1, 50000, null)
  return { id: 'r-' + uid(), name, items, ...(cooked ? { cookedWeight: cooked } : {}) }
}

export async function loadShares(): Promise<RecipeShare[]> {
  if (!supabase || !(await getSession())) return []
  const { data, error } = await sb().from('recipe_shares').select('id, sender, receiver, recipe, created_at').order('created_at', { ascending: false }).limit(60)
  if (error) throw new Error(error.message)
  return ((data ?? []) as { id: number; sender: string; receiver: string; recipe: unknown; created_at: string }[]).flatMap((r) => {
    const recipe = cleanShared(r.recipe)
    return recipe ? [{ id: r.id, sender: r.sender, receiver: r.receiver, recipe, at: r.created_at }] : []
  })
}

/** 'sent', 'not_friends', 'limit' or 'invalid' */
export async function sendRecipe(friend: string, r: Recipe): Promise<string> {
  const { data, error } = await sb().rpc('recipe_share_send', { other: friend, r: outgoing(r) })
  if (error) throw new Error(error.message)
  return String(data)
}

/** accepted, declined or withdrawn: the copy is removed */
export async function shareDone(id: number) {
  const { error } = await sb().rpc('recipe_share_done', { share_id: id })
  if (error) throw new Error(error.message)
}
