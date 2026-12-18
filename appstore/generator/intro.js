// Screenshots for the in-app intro (Settings › Anleitung): node intro.js de|en
// Writes raw-intro-<lang>/*.png; `python -I intro_webp.py` turns them into public/intro/<lang>/*.webp.
// Needs the same temporary hooks as all.js (window.__mockAi, coach without plan check) plus
// window.__mockFriends in src/friends.ts and paid = true in the icon picker – never commit those.
const path = require('path')
const fs = require('fs')
const { open, load, tab, clickText, sleep } = require('./lib')
const L = process.argv[2] === 'en' ? 'en' : 'de'
// `node intro.js de friends` makes only that screen
const ONLY = process.argv[3]
const OUT = path.join(__dirname, 'raw-intro-' + L)
fs.mkdirSync(OUT, { recursive: true })

const COACH_EN = [
  { id: 'm1', role: 'user', text: 'How was my week?' },
  { id: 'm2', role: 'assistant', text: 'Strong week, Max: 3 of 3 workouts and a week score of 80 – Elite. You hit a new bench press record. You still need 76 g of protein today to reach your goal.' },
  { id: 'm3', role: 'user', text: 'Log 250 g skyr with berries as a snack and build me a push day' },
  { id: 'm4', role: 'assistant', text: 'Done – just tap Apply.', actions: [
    { a: { kind: 'log' }, title: 'Log: Snacks, today', detail: '250 g skyr · 100 g berries · 205 kcal · 29 g protein' },
    { a: { kind: 'template' }, title: 'New template: Push Day', detail: 'Bench Press (Barbell) ×3 · Incline Chest Fly (Dumbbell) ×2 · Lateral Raise (Machine) ×3 · Triceps Pushdown ×2' },
  ] },
]
const T = {
  de: {
    coach: require('./ai-coach.json'),
    food: { text: '2 Eier, 2 Toast, halbe Avocado, Cappuccino', items: [['Vollkorntoast', 60, 147, 5.4, 25, 2.1], ['Ei, gekocht', 110, 171, 14, 1.2, 12], ['Avocado', 70, 112, 1.4, 1.3, 10.5], ['Cappuccino', 200, 76, 4, 6, 3.8]], comment: 'Toast mit 2 Scheiben, Eier mittelgroß angenommen.' },
    add: 'Hinzufügen', start: 'Workout starten', muscles: 'Muskeln', settings: 'Einstellungen', look: 'Darstellung', friends: 'Freunde',
  },
  en: {
    coach: COACH_EN,
    food: { text: '2 eggs, 2 toast, half an avocado, cappuccino', items: [['Wholegrain toast', 60, 147, 5.4, 25, 2.1], ['Egg, boiled', 110, 171, 14, 1.2, 12], ['Avocado', 70, 112, 1.4, 1.3, 10.5], ['Cappuccino', 200, 76, 4, 6, 3.8]], comment: 'Assumed 2 slices of toast and medium eggs.' },
    add: 'Add', start: 'Start workout', muscles: 'Muscles', settings: 'Settings', look: 'Appearance', friends: 'Friends',
  },
}[L]

const ago = (d) => new Date(Date.now() - d * 86400000).toISOString()
// challenge periods: this week (Monday), last week, this month
const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const monday = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d })()
const WEEK = 'w:' + iso(monday)
const LAST = 'w:' + iso(new Date(monday.getTime() - 7 * 86400000))
const MONTH = `m:${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}`
const P = (workouts, records, progress, score, week = true) => ({ workouts, records, progress, score, sets: workouts * 19, volume: workouts * (week ? 4600 : 4400) })
const periods = (w, m, l) => ({ [WEEK]: P(...w), [MONTH]: P(...m, false), [LAST]: P(...l) })
const MINE = periods([3, 5, 18, 80], [11, 13, 47, 78], [4, 6, 21, 84])
const st = (name, weekScore, weekWorkouts, rank, eatStreak, streakWeeks, bench, per) => ({
  name, weekScore, weekWorkouts, totalWorkouts: 40 + weekScore, streakWeeks, eatStreak, rank, stars: weekScore, achievements: 20,
  volumeWeek: weekWorkouts * 9800, lifts: { bench, squat: bench + 30, deadlift: bench + 60 }, lastWorkout: ago(1), periods: per,
})
const ch = (id, creator, opponent, metric, period, periodKey, status) => ({ id, creator, opponent, metric, period, periodKey, status, createdAt: ago(id) })
const CHALLENGES = [
  ch(1, 'f3', 'me', 'workouts', 'week', WEEK, 'pending'),
  ch(2, 'me', 'f1', 'records', 'week', WEEK, 'active'),
  ch(3, 'f2', 'me', 'progress', 'month', MONTH, 'active'),
  ch(9, 'me', 'f5', 'score', 'week', LAST, 'active'),
]
const DATA = {
  me: { name: 'Max', code: 'K7Q2XM' },
  friends: [
    { userId: 'f1', name: 'Lena', since: ago(40), stats: st('Lena', 86, 4, L === 'en' ? 'Warrior' : 'Krieger', 12, 9, 62.5, periods([4, 3, 20, 86], [12, 9, 44, 82], [4, 4, 17, 80])), updatedAt: ago(0) },
    { userId: 'f2', name: 'Jonas', since: ago(30), stats: st('Jonas', 74, 3, L === 'en' ? 'Squire' : 'Knappe', 5, 6, 95, periods([3, 2, 14, 74], [10, 8, 52, 72], [3, 3, 15, 71])), updatedAt: ago(0) },
    { userId: 'f3', name: 'Sarah', since: ago(20), stats: st('Sarah', 58, 2, L === 'en' ? 'Squire' : 'Knappe', 0, 3, 50, periods([2, 1, 9, 58], [7, 4, 30, 61], [3, 2, 11, 63])), updatedAt: ago(1) },
    { userId: 'f5', name: 'Tim', since: ago(15), stats: st('Tim', 49, 2, L === 'en' ? 'Recruit' : 'Rekrut', 3, 2, 70, periods([2, 1, 7, 49], [6, 3, 22, 55], [3, 2, 12, 69])), updatedAt: ago(2) },
    { userId: 'f6', name: 'Anna', since: ago(10), stats: st('Anna', 37, 1, L === 'en' ? 'Recruit' : 'Rekrut', 0, 1, 40, periods([1, 0, 4, 37], [4, 2, 15, 45], [2, 1, 6, 42])), updatedAt: ago(3) },
  ],
  requests: [],
}
const FRIENDS = { data: DATA, challenges: CHALLENGES }

const shot = async (page, name) => { await sleep(1000); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log(L, name) }
const top = (page) => page.evaluate(() => { const s = document.querySelector('.screen'); if (s) s.scrollTo(0, 0); window.scrollTo(0, 0) })
const dropActive = (page) => page.evaluate(async () => {
  const db = await import('/src/db.ts')
  const s = await db.loadAll()
  for (const w of s.workouts) if (w.status === 'active') await db.del('workouts', w.id)
})
const setLang = (page, l) => page.evaluate(async (l) => {
  const db = await import('/src/db.ts')
  const s = await db.loadAll()
  await db.saveSettings({ ...s.settings, lang: l, appIcon: 'aurora' })
  localStorage.removeItem('vis.coach.v1')
  localStorage.removeItem('vis.nutPage')
}, l)

;(async () => {
  // wider than a real phone, so the small phones in the intro show more and look less zoomed in
  const { browser, page } = await open(480)
  await load(page)
  await dropActive(page)
  await setLang(page, L)
  await load(page)
  await page.addStyleTag({ content: '.plan-badge{display:none!important}' })

  if (ONLY === 'friends') { await friends(page); await browser.close(); return }

  await tab(page, 2); await top(page); await shot(page, 'home')
  await tab(page, 3); await top(page); await shot(page, 'food')
  await tab(page, 0); await top(page); await shot(page, 'stats')
  await tab(page, 4); await top(page); await shot(page, 'profile')
  await tab(page, 1)
  await page.evaluate((h) => [...document.querySelectorAll('h2')].find((x) => x.textContent === h)?.scrollIntoView({ block: 'start' }), T.muscles)
  await page.evaluate(() => { const s = document.querySelector('.screen'); if (s) s.scrollBy(0, -70); else window.scrollBy(0, -70) })
  await shot(page, 'body-muscles')

  await friends(page)

  // appearance: the light mode (with the Aurora icon chosen)
  await page.evaluate(async () => {
    const db = await import('/src/db.ts')
    const s = await db.loadAll()
    await db.saveSettings({ ...s.settings, theme: 'light' })
  })
  await load(page)
  await page.addStyleTag({ content: '.plan-badge{display:none!important}' })
  await tab(page, 2); await top(page)
  await shot(page, 'look')
  await page.evaluate(async () => {
    const db = await import('/src/db.ts')
    const s = await db.loadAll()
    await db.saveSettings({ ...s.settings, theme: 'dark' })
  })

  // coach
  await load(page)
  await page.evaluate((m) => localStorage.setItem('vis.coach.v1', JSON.stringify(m)), T.coach)
  await tab(page, 2)
  await page.click('.coach-btn'); await sleep(900)
  await shot(page, 'coach')
  await page.evaluate(() => localStorage.removeItem('vis.coach.v1'))

  // AI food entry from text
  await load(page)
  await page.evaluate((f) => {
    window.__mockAi = async (body) => {
      await new Promise((r) => setTimeout(r, 300))
      if (body.mode !== 'text') return {}
      return { items: f.items.map(([name, grams, kcal, protein, carbs, fat]) => ({ name, grams, kcal, protein, carbs, fat, ref: '' })), comment: f.comment }
    }
  }, T.food)
  await tab(page, 3)
  await clickText(page, '.btn', T.add)
  await page.type('input.input', T.food.text, { delay: 5 })
  await sleep(500)
  await page.click('.ai-row'); await sleep(1500)
  await shot(page, 'ai-food')

  await workout(page)

  await page.evaluate(async () => {
    const db = await import('/src/db.ts')
    const s = await db.loadAll()
    await db.saveSettings({ ...s.settings, lang: 'de', appIcon: 'default' })
  })
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })

// friends: running challenges and the ranking (staged, no account needed)
async function friends(page) {
  await page.evaluate((f, m) => { window.__mockFriends = f; window.__mockMine = m }, FRIENDS, MINE)
  await tab(page, 4); await top(page)
  await page.evaluate(() => document.querySelector('.friends-btn').click()); await sleep(1200)
  await page.evaluate(() => { const b = document.querySelector('.fullsheet-body'); const h = [...document.querySelectorAll('.section-title h2')].find((x) => /Challenges/i.test(x.textContent)); if (b && h) b.scrollTo(0, h.offsetTop - 135) })
  await shot(page, 'friends')
  await load(page)
}

async function workout(page) {
  // running workout: first sets beat the last time (records and progress)
  await load(page)
  await tab(page, 2)
  await page.click('.card.tpl.tpl-next'); await sleep(700)
  await clickText(page, '.btn', T.start); await sleep(900)
  await page.evaluate(async () => {
    const db = await import('/src/db.ts')
    const s = await db.loadAll()
    const w = s.workouts.find((x) => x.status === 'active')
    const last = s.workouts.filter((x) => x.status === 'done' && x.templateId === w.templateId).pop()
    const prev = (i) => last.exercises.find((e) => e.exerciseId === w.exercises[i].exerciseId).sets
    const p0 = prev(0), p1 = prev(1)
    w.exercises[0].sets[0] = { weight: p0[0].weight + 5, reps: p0[0].reps, done: true }
    w.exercises[0].sets[1] = { weight: p0[1].weight, reps: p0[1].reps + 1, done: true }
    w.exercises[1].sets = w.exercises[1].sets.map((x, i) => (i < 2 ? { weight: p1[i].weight, reps: p1[i].reps + 1, done: true } : x))
    w.startedAt = new Date(Date.now() - 23 * 60000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19)
    await db.put('workouts', w)
  })
  await load(page)
  await page.evaluate(() => [...document.querySelectorAll('.hero')][0]?.click()); await sleep(1200)
  await shot(page, 'workout')
  await dropActive(page)
}
