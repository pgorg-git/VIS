import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { Sheet } from './ui'

/** Open-source licences of the code VIS ships (public/licenses.txt, written by scripts/licenses.mjs) */
export function Licenses({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    fetch(import.meta.env.BASE_URL + 'licenses.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText, () => setFailed(true))
  }, [])
  // the headings of the file: "name version — licence"
  const heads = text ? [...text.matchAll(/^={72}\n(.+) — (.+)\n={72}$/gm)].map((m) => [m[1], m[2]]) : []
  return (
    <Sheet onClose={onClose}>
      <h3>{t('Open-Source-Lizenzen', 'Open-source licences')}</h3>
      <p className="faint" style={{ fontSize: 13, margin: '4px 0 12px' }}>
        {t('VIS nutzt diese freie Software. Danke an alle, die sie bauen.', 'VIS uses this free software. Thanks to everyone who builds it.')}
      </p>
      {failed && <p className="faint">{t('Die Lizenzen konnten nicht geladen werden.', 'The licences could not be loaded.')}</p>}
      {!text && !failed && <p className="faint">…</p>}
      {heads.length > 0 && (
        <div className="card lic-list">
          {heads.map(([name, kind]) => <div key={name}><span>{name}</span><b>{kind}</b></div>)}
        </div>
      )}
      {text && <pre className="lic-text">{text}</pre>}
    </Sheet>
  )
}
