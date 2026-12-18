import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import type { Session } from '../../features/voice/ConversationEngine'
import { COLLECT_ORDER } from '../../features/voice/ConversationFlow'
import { FIELD_LABELS, summaryRows } from '../../features/voice/SpeechPrompts'
import type { FieldKey } from '../../features/voice/SpeechParser'

const ROW_STEP: Record<string, string> = { village: 'village', machineryType: 'machinery', operation: 'operation', land: 'landArea', requiredDate: 'requiredDate', urgency: 'urgency', budgetAmount: 'budget', farmerName: 'farmerName' }

/** Right-hand panel: every answer appears here as soon as the engine accepts it. */
export function LiveInfoPanel({ session, canEdit, onEdit }: { session: Session; canEdit: boolean; onEdit: (f: FieldKey) => void }) {
  const rows = summaryRows(session.language, session.data)
  const prev = useRef<Record<string, string>>({})
  const [flash, setFlash] = useState<string[]>([])
  useEffect(() => {
    const changed = rows.filter((r) => prev.current[r.key] !== undefined && prev.current[r.key] !== r.value).map((r) => r.key)
    prev.current = Object.fromEntries(rows.map((r) => [r.key, r.value]))
    if (changed.length) { setFlash(changed); const t = setTimeout(() => setFlash([]), 1300); return () => clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.map((r) => r.value).join('|')])

  return (
    <section className="info-panel" aria-label="Information collected so far">
      <h2>Your request so far</h2>
      <p className="small muted">Filled in as you answer. Nothing is saved until you confirm.</p>
      {rows.map((r) => {
        const answered = session.completed.includes(ROW_STEP[r.key] as never)
        return (
          <div key={r.key} className={`info-row ${flash.includes(r.key) ? 'flash' : ''}`}>
            <div>
              <div className="k">{FIELD_LABELS['en-IN'][r.key]}</div>
              <div className={`v ${answered ? '' : 'empty'}`} lang={session.language.slice(0, 2)}>{answered ? r.value : '—'}</div>
            </div>
            {canEdit && answered && <button className="link-btn" onClick={() => onEdit(r.key as FieldKey)} aria-label={`Change ${FIELD_LABELS['en-IN'][r.key]}`}><Pencil size={14} /> Change</button>}
          </div>
        )
      })}
      <p className="small muted" style={{ marginTop: 10 }}>{session.completed.filter((s) => COLLECT_ORDER.includes(s)).length} of {COLLECT_ORDER.length} answers collected</p>
    </section>
  )
}
