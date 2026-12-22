import { useEffect, useMemo, useState } from 'react'
import { Pencil, MapPinOff } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { SearchList } from './SearchList'
import { useStateIndex, useStates, useVillages } from './useLocationData'
import { Alert, Busy } from '../common'
import type { Place, Village } from '../../features/location/types'
import { isInhabited, STATUS_TEXT } from '../../features/location/types'
import { villageKeys } from '../../features/location/search'
import type { AreaCtx } from '../../features/voice/ConversationEngine'

type Level = 'state' | 'district' | 'subDistrict' | 'village'
export interface AreaSel { stateCode: number; stateName: string; districtCode: number; districtName: string; subDistrictCode: number; subDistrictName: string }

const toArea = (p: Place | AreaSel | AreaCtx): AreaSel => ({ stateCode: p.stateCode, stateName: p.stateName, districtCode: p.districtCode, districtName: p.districtName, subDistrictCode: p.subDistrictCode, subDistrictName: p.subDistrictName })

/** Collapsed "chip" that shows a finished step with a Change button. */
function Done({ label, value, onChange, changeText }: { label: string; value: string; onChange: () => void; changeText: string }) {
  return (
    <div className="loc-done"><div><div className="k">{label}</div><div className="v">{value}</div></div>
      <button type="button" className="link-btn" onClick={onChange}><Pencil size={14} /> {changeText}</button></div>
  )
}

/**
 * State/UT -> District -> Sub-district (-> Village). Every step is searchable (English names, plus local names for
 * villages), shows only the data of the previous choice, and can be changed afterwards.
 */
export function PlacePicker({ area, onArea, withVillage, onPlace, place }: {
  area: AreaSel | null
  onArea: (a: AreaSel | null) => void
  /** also pick the village (false for the call: the village is spoken) */
  withVillage?: boolean
  place?: Place | null
  onPlace?: (p: Place | null) => void
}) {
  const { t } = useI18n()
  const [sel, setSel] = useState<Partial<AreaSel>>(area ? toArea(area) : place ? toArea(place) : {})
  const [editing, setEditing] = useState<Level | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [unlisted, setUnlisted] = useState(false)
  const [altName, setAltName] = useState('')

  const states = useStates()
  const index = useStateIndex(sel.stateCode ?? null)
  const villages = useVillages(withVillage ? sel.stateCode ?? null : null, sel.districtCode ?? null, sel.subDistrictCode ?? null)

  // keep parent informed about the finished area (or null while incomplete)
  useEffect(() => {
    const done = sel.stateCode && sel.districtCode && sel.subDistrictCode && sel.stateName && sel.districtName && sel.subDistrictName
    if (done) onArea(sel as AreaSel); else if (area) onArea(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.stateCode, sel.districtCode, sel.subDistrictCode])

  const level: Level = editing ?? (!sel.stateCode ? 'state' : !sel.districtCode ? 'district' : !sel.subDistrictCode ? 'subDistrict' : 'village')
  const districts = index.data?.districts ?? []
  const subs = districts.find((d) => d.code === sel.districtCode)?.subDistricts ?? []
  const ordered = useMemo(() => {
    const v = villages.data ?? []
    const inh = v.filter(isInhabited)
    return showAll || inh.length === 0 ? [...inh, ...v.filter((x) => !isInhabited(x))] : inh
  }, [villages.data, showAll])

  const reset = (from: Level) => {
    setEditing(from); setUnlisted(false)
    if (from === 'state') setSel({})
    else if (from === 'district') setSel((s) => ({ stateCode: s.stateCode, stateName: s.stateName }))
    else if (from === 'subDistrict') setSel((s) => ({ stateCode: s.stateCode, stateName: s.stateName, districtCode: s.districtCode, districtName: s.districtName }))
    onPlace?.(null)
  }
  const pick = (patch: Partial<AreaSel>) => { setSel((s) => ({ ...s, ...patch })); setEditing(null); onPlace?.(null) }

  const pickVillage = (v: Village) => {
    onPlace?.({ ...(sel as AreaSel), villageCode: v.code, villageName: v.name, villageNameLocal: v.local || null, villageListed: true })
    setEditing('village')
  }
  const chosenVillage = place && sel.subDistrictCode === place.subDistrictCode ? place : null

  return (
    <div className="place-picker">
      {sel.stateCode && editing !== 'state' && <Done label={t('loc.state')} value={sel.stateName!} changeText={t('loc.change')} onChange={() => reset('state')} />}
      {sel.districtCode && editing !== 'district' && editing !== 'state' && <Done label={t('loc.district')} value={sel.districtName!} changeText={t('loc.change')} onChange={() => reset('district')} />}
      {sel.subDistrictCode && editing !== 'subDistrict' && editing !== 'district' && editing !== 'state' && <Done label={t('loc.subDistrict')} value={sel.subDistrictName!} changeText={t('loc.change')} onChange={() => reset('subDistrict')} />}

      {level === 'state' && (states.loading ? <Busy label={t('loc.loading')} /> : states.error ? <Alert kind="error">{t('loc.loadFail')} <button type="button" className="link-btn" onClick={states.retry}>{t('common.retry')}</button></Alert> : (
        <>
          <div className="k">{t('loc.state')}</div>
          <SearchList items={states.data ?? []} keyOf={(s) => s.code} title={(s) => s.name} subtitle={(s) => t('loc.count', { n: s.villages.toLocaleString() })}
            searchKeys={(s) => [s.name]} onPick={(s) => pick({ stateCode: s.code, stateName: s.name, districtCode: undefined, districtName: undefined, subDistrictCode: undefined, subDistrictName: undefined })}
            placeholder={t('loc.search')} emptyText={t('loc.noMatch')} ariaLabel={t('loc.state')} />
        </>
      ))}

      {level === 'district' && (index.loading ? <Busy label={t('loc.loading')} /> : index.error ? <Alert kind="error">{t('loc.loadFail')} <button type="button" className="link-btn" onClick={index.retry}>{t('common.retry')}</button></Alert> : (
        <>
          <div className="k">{t('loc.district')}</div>
          <SearchList items={districts} keyOf={(d) => d.code} title={(d) => d.name} subtitle={(d) => t('loc.count', { n: d.subDistricts.reduce((n, s) => n + s.villages, 0).toLocaleString() })}
            searchKeys={(d) => [d.name]} onPick={(d) => pick({ districtCode: d.code, districtName: d.name, subDistrictCode: undefined, subDistrictName: undefined })}
            placeholder={t('loc.search')} emptyText={t('loc.noMatch')} ariaLabel={t('loc.district')} />
        </>
      ))}

      {level === 'subDistrict' && (
        <>
          <div className="k">{t('loc.subDistrict')}</div>
          <SearchList items={subs} keyOf={(s) => s.code} title={(s) => s.name} subtitle={(s) => t('loc.count', { n: s.villages.toLocaleString() })}
            searchKeys={(s) => [s.name]} onPick={(s) => pick({ subDistrictCode: s.code, subDistrictName: s.name })}
            placeholder={t('loc.search')} emptyText={t('loc.noMatch')} ariaLabel={t('loc.subDistrict')} />
        </>
      )}

      {withVillage && level === 'village' && sel.subDistrictCode && (
        chosenVillage && !unlisted ? (
          <Done label={t('loc.village')} value={`${chosenVillage.villageName}${chosenVillage.villageListed ? '' : ' – ' + t('loc.review')}`} changeText={t('loc.change')} onChange={() => { onPlace?.(null); setEditing('village') }} />
        ) : unlisted ? (
          <div className="stack">
            <div className="field"><label htmlFor="alt-village">{t('loc.altName')}</label>
              <input id="alt-village" type="text" value={altName} maxLength={60} onChange={(e) => setAltName(e.target.value)} />
              <span className="hint">{t('loc.altHint')}</span></div>
            <div className="row">
              <button type="button" className="btn" disabled={altName.trim().length < 2}
                onClick={() => { onPlace?.({ ...(sel as AreaSel), villageCode: null, villageName: altName.trim(), villageNameLocal: null, villageListed: false }); setUnlisted(false) }}>{t('common.ok')}</button>
              <button type="button" className="btn secondary" onClick={() => setUnlisted(false)}>{t('common.back')}</button>
            </div>
          </div>
        ) : villages.loading ? <Busy label={t('loc.loading')} /> : villages.error ? <Alert kind="error">{t('loc.loadFail')} <button type="button" className="link-btn" onClick={villages.retry}>{t('common.retry')}</button></Alert> : (
          <>
            <div className="k">{t('loc.village')} · {t('loc.onlyInhabited')}</div>
            <SearchList items={ordered} keyOf={(v) => v.code} title={(v) => (v.local && v.local !== v.name ? `${v.name} · ${v.local}` : v.name)}
              subtitle={(v) => `LGD ${v.code}${isInhabited(v) ? '' : ' · ' + STATUS_TEXT[v.status]}`} searchKeys={villageKeys} onPick={pickVillage}
              placeholder={t('loc.search')} emptyText={t('err.villageNotFound')} ariaLabel={t('loc.village')} />
            <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> {t('loc.showAll')}</label>
            <button type="button" className="btn secondary" onClick={() => setUnlisted(true)}><MapPinOff size={18} /> {t('loc.notListed')}</button>
          </>
        )
      )}
    </div>
  )
}
