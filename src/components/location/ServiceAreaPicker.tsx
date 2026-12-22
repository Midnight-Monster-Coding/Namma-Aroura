import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { PlacePicker, type AreaSel } from './PlacePicker'
import type { Place, ServiceArea } from '../../features/location/types'
import { areaKey, areaLabel } from '../../features/location/place'

const MAX_AREAS = 50

/** Providers/equipment owners add any mix of whole districts, whole sub-districts and single villages (LGD codes). */
export function ServiceAreaPicker({ value, onChange }: { value: ServiceArea[]; onChange: (v: ServiceArea[]) => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [area, setArea] = useState<AreaSel | null>(null)
  const [villageMode, setVillageMode] = useState(false)
  const [place, setPlace] = useState<Place | null>(null)
  const add = (a: ServiceArea) => { if (!value.some((x) => areaKey(x) === areaKey(a)) && value.length < MAX_AREAS) onChange([...value, a]) }
  const close = () => { setOpen(false); setArea(null); setVillageMode(false); setPlace(null) }
  return (
    <div className="stack">
      <div className="chips" aria-live="polite">
        {value.map((a) => (
          <span key={areaKey(a)} className="area-chip">{areaLabel(a)}
            <button type="button" className="link-btn" aria-label={`Remove ${areaLabel(a)}`} onClick={() => onChange(value.filter((x) => areaKey(x) !== areaKey(a)))}><X size={14} /></button></span>
        ))}
      </div>
      {!open ? <button type="button" className="btn secondary" onClick={() => setOpen(true)} disabled={value.length >= MAX_AREAS}><Plus size={18} /> Add a service area</button> : (
        <div className="card flat stack">
          <PlacePicker area={area} onArea={setArea} withVillage={villageMode} place={place} onPlace={setPlace} />
          {area && !villageMode && (
            <div className="row">
              <button type="button" className="btn" onClick={() => { add({ level: 'subDistrict', ...area, villageCode: null, villageName: null }); close() }}>Whole sub-district: {area.subDistrictName}</button>
              <button type="button" className="btn secondary" onClick={() => { add({ level: 'district', stateCode: area.stateCode, stateName: area.stateName, districtCode: area.districtCode, districtName: area.districtName, subDistrictCode: null, subDistrictName: null, villageCode: null, villageName: null }); close() }}>Whole district: {area.districtName}</button>
              <button type="button" className="btn secondary" onClick={() => setVillageMode(true)}>A single village…</button>
            </div>
          )}
          {villageMode && place?.villageListed && (
            <button type="button" className="btn" onClick={() => { add({ level: 'village', stateCode: place.stateCode, stateName: place.stateName, districtCode: place.districtCode, districtName: place.districtName, subDistrictCode: place.subDistrictCode, subDistrictName: place.subDistrictName, villageCode: place.villageCode, villageName: place.villageName }); close() }}>Add {place.villageName}</button>
          )}
          <button type="button" className="btn secondary" onClick={close}>{t('common.back')}</button>
        </div>
      )}
    </div>
  )
}
