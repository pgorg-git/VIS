// Emails the developer when the database gets close to the plan's size limit (migration 0022).
// Called hourly by pg_cron (app_private.storage_watch) only when the level is reached. It checks
// the level again itself and mails at most once a day (sooner when it got worse), so calling it
// from outside does nothing useful – no secret needed.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await sb.rpc('storage_status').maybeSingle()
  if (error || !data) return new Response('status', { status: 500 })
  const st = data as { db_bytes: number; limit_bytes: number; pct: number; block_pct: number; level: number; alerted_at: string | null; alerted_level: number }
  const recent = st.alerted_at && Date.parse(st.alerted_at) > Date.now() - 86400e3
  if (st.level === 0 || (st.level <= st.alerted_level && recent)) return new Response(JSON.stringify({ mailed: false }))

  const mb = (b: number) => Math.round(b / 1024 / 1024)
  const blocked = st.level === 2
  const subject = blocked ? `[VIS] Datenbank voll (${st.pct} %) – Cloud-Backups pausiert` : `[VIS] Datenbank fast voll (${st.pct} %)`
  const text = [
    `Die Supabase-Datenbank ist zu ${st.pct} % voll (${mb(st.db_bytes)} von ${mb(st.limit_bytes)} MB).`,
    blocked
      ? `Ab ${st.block_pct} % nimmt VIS keine neuen Cloud-Backups mehr an. Die Daten bleiben auf den Geräten der Nutzer und werden nachgeladen, sobald wieder Platz ist.`
      : `Ab ${st.block_pct} % pausiert VIS neue Cloud-Backups, damit das Limit nicht überschritten wird.`,
    'Lösung: im Supabase-Dashboard den Plan upgraden (Settings → Billing) und danach das Limit in app_private.storage_limits.limit_bytes anpassen.',
  ].join('\n\n')

  // claim this alert first: if that fails nothing is sent, so there can never be a mail flood
  const { error: markErr } = await sb.rpc('storage_mark_alerted', { lvl: st.level })
  if (markErr) return new Response(JSON.stringify({ mailed: false, error: markErr.message }), { status: 500 })

  const key = Deno.env.get('RESEND_API_KEY')
  const to = Deno.env.get('FEEDBACK_TO')
  let mailed = false
  if (key && to) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('FEEDBACK_FROM') || 'VIS <onboarding@resend.dev>',
        to: [to], subject, text, html: text.split('\n\n').map((p) => `<p>${p}</p>`).join(''),
      }),
    })
    mailed = res.ok
  }
  return new Response(JSON.stringify({ mailed }), { headers: { 'Content-Type': 'application/json' } })
})
