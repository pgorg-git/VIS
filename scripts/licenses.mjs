// Writes public/licenses.txt: the licence texts of the open-source code the app ships
// (shown under Settings → Help & info → Open-source licences). Runs before every build.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const pkgs = [
  'react', 'react-dom', 'scheduler',
  '@supabase/supabase-js', '@supabase/auth-js', '@supabase/functions-js', '@supabase/postgrest-js', '@supabase/realtime-js', '@supabase/storage-js',
  '@ui-sdk/core', '@ui-sdk/react',
  '@zxing/browser', '@zxing/library', 'idb',
  '@capacitor/core', '@capacitor/ios',
  'workbox-window', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies',
  '@mediapipe/tasks-vision', // web version only
]
const parts = []
const vendor = 'src/vendor/liquid-glass/LICENSE'
if (existsSync(vendor)) parts.push(['Liquid Glass UI (github.com/bilalgursen/liquid-glass)', 'MIT', readFileSync(vendor, 'utf8')])
for (const p of pkgs) {
  const dir = `node_modules/${p}`
  if (!existsSync(`${dir}/package.json`)) continue
  const meta = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'))
  const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license'].map((f) => `${dir}/${f}`).find((f) => existsSync(f))
  const text = file ? readFileSync(file, 'utf8') : `${meta.license} licence (no licence file in the package)`
  const kind = /Apache License/.test(text) ? 'Apache-2.0' : meta.license
  parts.push([`${p} ${meta.version}`, kind, text])
}
const out = parts.map(([name, kind, text]) => `${'='.repeat(72)}\n${name} — ${kind}\n${'='.repeat(72)}\n\n${text.trim()}\n`).join('\n')
writeFileSync('public/licenses.txt', out)
console.log(`licenses.txt: ${parts.length} entries`)
