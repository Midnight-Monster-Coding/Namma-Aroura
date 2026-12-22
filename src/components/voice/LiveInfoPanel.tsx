import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import type { Session } from '../../features/voice/ConversationEngine'
import { COLLECT_ORDER } from '../../features/voice/ConversationFlow'
import { summaryRows } from '../../features/voice/SpeechPrompts'
import type { FieldKey } from '../../features/voice/SpeechParser'
import { useI18n } from '../../i18n/I18nProvider'
import { getLanguage } from '../../i18n/languages/registry'
import type { TKey } from '../../i18n/i18n'

const ROW_STEP: Record<string, string> = { village: 'village', machineryType: 'machinery', operation: 'operation', land: 'landArea', requiredDate: 'requiredDate', urgency: 'urgency', budgetAmount: 'budget', farmerName: 'farmerName' }

/** Right-hand panel: every answer appears here as soon as the engine accepts it. */
export function LiveInfoPanel({ session, canEdit, onEdit }: { session: Session; canEdit: boolean; onEdit: (f: FieldKey) => void }) {
  const { t } = useI18n()
  const rows = summaryRows(session.language, session.data)
  const prev = useRef<Record<string, string>>({})
  const [flash, setFlash] = useState<string[]>([])
  useEffect(() => {
    const changed = rows.filter((r) => prev.current[r.key] !== undefined && prev.current[r.key] !== r.value).map((r) => r.key)
    prev.current = Object.fromEntries(rows.map((r) => [r.key, r.value]))
    if (changed.length) { setFlash(changed); const id = setTimeout(() => setFlash([]), 1300); return () => clearTimeout(id) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.map((r) => r.value).join('|')])

  return (
    <section className="info-panel" aria-label={t('call.soFar')}>
      <h2>{t('call.soFar')}</h2>
      <p className="small muted">{t('call.soFarHint')}</p>
      {session.area && <p className="small"><strong>{session.area.subDistrictName}</strong>, {session.area.districtName}, {session.area.stateName}</p>}
      {rows.map((r) => {
        const answered = session.completed.includes(ROW_STEP[r.key] as never)
        const label = t(`field.${r.key}` as TKey)
        return (
          <div key={r.key} className={`info-row ${flash.includes(r.key) ? 'flash' : ''}`}>
            <div>
              <div className="k">{label}</div>
              <div className={`v ${answered ? '' : 'empty'}`} lang={getLanguage(session.language).htmlLang}>{answered ? r.value : '—'}</div>
            </div>
            {canEdit && answered && <button className="link-btn" onClick={() => onEdit(r.key as FieldKey)} aria-label={`${t('call.change')} ${label}`}><Pencil size={14} /> {t('call.change')}</button>}
          </div>
        )
      })}
      <p className="small muted" style={{ marginTop: 10 }}>{t('call.progress', { done: session.completed.filter((s) => COLLECT_ORDER.includes(s)).length, total: COLLECT_ORDER.length })}</p>
    </section>
  )
}
