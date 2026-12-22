import { useMemo, useState } from 'react'
import { store } from '../services/repositories'
import { IS_DEMO } from '../services/config'
import { useFarmerUid, useStaff } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import type { ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import { Alert, ErrorBox, Loading, PageHeader, UrgencyBadge } from '../components/common'
import { GeoMap, type Marker } from '../components/maps/GeoMap'
import { PlacePicker, type AreaSel } from '../components/location/PlacePicker'
import { machineryLabel, operationLabel } from '../data/machineryCategories'
import { computeDemandGroups } from '../features/requests/demandGrouping'
import { demoCentre, placeOf, shortPlaceLabel, bestCoverage } from '../features/location/place'
import type { Place } from '../features/location/types'
import { isValidCoord } from '../utils/distanceUtils'
import { formatDate } from '../utils/dateUtils'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const pkey = (p: Place) => (p.villageListed ? `c${p.villageCode}` : `u${p.districtCode}:${p.subDistrictCode}:${p.villageName.toLowerCase()}`)

/**
 * Location-aware map + list. Coordinates exist only where we really have them: an exact GPS point the farmer shared, or the
 * demo's hand-entered village centres. Everything else is list-only and says so. Nothing is offset, jittered or guessed;
 * overlapping markers are clustered by the map component.
 */
export default function MapPage() {
  const staff = useStaff()
  const { uid } = useFarmerUid()
  const scopeKey = staff.isAdmin ? 'admin' : staff.canOperate ? 'provider' : 'farmer'
  const reqs = useSub<ServiceRequest[]>(
    scopeKey === 'admin' ? (cb, e) => store.subscribeRequests({ role: 'admin' }, cb, e)
      : scopeKey === 'provider' ? (cb, e) => store.subscribeRequests({ role: 'provider', uid: staff.user!.uid }, cb, e)
        : uid ? (cb, e) => store.subscribeRequests({ role: 'farmer', uid }, cb, e) : null, [scopeKey, uid, staff.user?.uid])
  const eq = useSub<Equipment[]>(uid ? (cb, e) => store.subscribeEquipment({ role: 'all' }, cb, e) : null, [uid])
  const [show, setShow] = useState({ demand: true, providers: true, groups: true })
  const [area, setArea] = useState<AreaSel | null>(null)
  const [filtering, setFiltering] = useState(false)

  const inArea = (p: Place) => !area || (p.stateCode === area.stateCode && p.districtCode === area.districtCode && p.subDistrictCode === area.subDistrictCode)

  const view = useMemo(() => {
    const ms: Marker[] = []
    const noCoords: string[] = []
    const active = (reqs.data ?? []).filter((r) => ['open', 'quoted'].includes(r.status) && inArea(placeOf(r)))
    const machines = (eq.data ?? []).filter((e) => e.availabilityStatus === 'available' && (!area || inArea(placeOf(e)) || (e.serviceAreas ?? []).some((a) => bestCoverage([a], { stateCode: area.stateCode, districtCode: area.districtCode, subDistrictCode: area.subDistrictCode } as Place) > 0)))
    // group by LGD place key – two villages with the same name never merge
    const byPlace = new Map<string, { place: Place; reqs: ServiceRequest[] }>()
    active.forEach((r) => { const p = placeOf(r); const k = pkey(p); byPlace.set(k, { place: p, reqs: [...(byPlace.get(k)?.reqs ?? []), r] }) })
    for (const [k, { place, reqs: list }] of byPlace) {
      // exact GPS only if every request in this place has one; otherwise fall back to the village centre (if known)
      const gps = list.filter((r) => isValidCoord(r.location))
      const centre = demoCentre(place)
      const urgent = list.some((r) => r.urgency !== 'normal')
      const detail = list.map((r) => `${esc(machineryLabel(r.machineryType))} – ${esc(operationLabel(r.operation))}, ${formatDate(r.requiredDate)}${r.urgency === 'emergency' ? ' (EMERGENCY)' : ''}`).join('<br/>')
      const title = `<strong>${esc(shortPlaceLabel(place))}</strong> – ${list.length} open request(s)${urgent ? ' · priority' : ''}<br/>${detail}`
      if (!show.demand) continue
      if (gps.length) gps.forEach((r) => ms.push({ id: `g-${r.id}`, lat: r.location!.lat, lng: r.location!.lng, kind: r.urgency === 'emergency' ? 'urgent' : 'farmer', precision: 'gps', label: '1', html: title }))
      else if (centre) ms.push({ id: `d-${k}`, ...centre, kind: list.some((r) => r.urgency === 'emergency') ? 'urgent' : 'farmer', precision: 'village-centre', label: String(list.length), html: title })
      else noCoords.push(`${shortPlaceLabel(place)}: ${list.length} request(s) – no verified coordinates, shown in the list only`)
    }
    if (show.groups) computeDemandGroups(active).forEach((g) => {
      const p = placeOf(g.requests[0]); const c = demoCentre(p); if (!c) return
      ms.push({ id: g.id, ...c, kind: 'group', precision: 'village-centre', label: String(g.requests.length), html: `<strong>Potential shared demand</strong><br/>${g.requests.length} farmers · ${esc(machineryLabel(g.machineryType))} · ${esc(operationLabel(g.operation))}<br/>${esc(g.villages.join('; '))}<br/><em>Not confirmed until a provider accepts.</em>` })
    })
    machines.forEach((e) => {
      const c = demoCentre(placeOf(e))
      if (!c) { noCoords.push(`${e.ownerName}: ${machineryLabel(e.machineryType)} in ${shortPlaceLabel(placeOf(e))} – no verified coordinates`); return }
      if (show.providers) ms.push({ id: `p-${e.id}`, ...c, kind: 'provider', precision: 'village-centre', label: 'P', html: `<strong>${esc(e.ownerName)}</strong><br/>${esc(machineryLabel(e.machineryType))} · ${esc(e.model)}<br/>Available` })
    })
    return { markers: ms, noCoords, byPlace: [...byPlace.values()], machines }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqs.data, eq.data, show, area])

  const scopeText = scopeKey === 'admin' ? 'all requests' : scopeKey === 'provider' ? 'open requests you can see' : 'your own requests'
  return (
    <div className="container page stack">
      <PageHeader title="Demand and machinery map" subtitle={`Showing ${scopeText} and available machinery${area ? ` in ${area.subDistrictName}, ${area.districtName}` : ' across all locations'}`} />
      {IS_DEMO && <Alert kind="warn">Map points are <strong>approximate village centres</strong> hand-entered for the demo – not exact farmer or provider locations. Villages without coordinates appear in the list only. Sample data is labelled “Sample”.</Alert>}
      <div className="card flat">
        <div className="row between"><strong>{area ? `${area.subDistrictName}, ${area.districtName}, ${area.stateName}` : 'All locations'}</strong>
          <button type="button" className="btn sm secondary" onClick={() => { setFiltering((f) => !f); if (filtering) setArea(null) }}>{filtering ? 'Clear place filter' : 'Filter by place'}</button></div>
        {filtering && <div style={{ marginTop: 10, maxWidth: 560 }}><PlacePicker area={area} onArea={setArea} /></div>}
      </div>
      <div className="row">
        <div className="legend" aria-label="Legend">
          <span><span className="pin farmer approx" /> Village centre (approx.)</span><span><span className="pin farmer gps" /> Exact GPS shared</span><span><span className="pin urgent" /> Urgent / emergency</span><span><span className="pin provider" /> Provider machinery</span><span><span className="pin group" /> Shared-demand group</span>
        </div>
        <div className="chips">
          {(['demand', 'providers', 'groups'] as const).map((k) => <button key={k} className="chip" aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>{k === 'demand' ? 'Demand' : k === 'providers' ? 'Providers' : 'Groups'}</button>)}
        </div>
      </div>
      {(reqs.error || eq.error) && <ErrorBox message={(reqs.error || eq.error)!} />}
      {reqs.loading || eq.loading ? <Loading /> : (
        <div className="map-layout">
          <GeoMap markers={view.markers} />
          <aside aria-label="List view" className="list-scroll">
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>List view</h2>
            {view.byPlace.length === 0 && <p className="muted">No open requests to show{area ? ' in this place' : ''}.</p>}
            {view.byPlace.map(({ place, reqs: list }) => (
              <div key={pkey(place)} className="card flat">
                <h3 style={{ marginBottom: 4 }}>{shortPlaceLabel(place)}{!place.villageListed && <span className="badge demo"> unlisted</span>}</h3>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{list.map((r) => <li key={r.id}>{machineryLabel(r.machineryType)} · {operationLabel(r.operation)} · {formatDate(r.requiredDate)} <UrgencyBadge urgency={r.urgency} /></li>)}</ul>
              </div>
            ))}
            <div className="card flat"><h3 style={{ marginBottom: 4 }}>Available machinery</h3>
              {view.machines.length === 0 ? <p className="small muted">None listed here.</p> : <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{view.machines.map((e) => <li key={e.id}>{shortPlaceLabel(placeOf(e))}: {machineryLabel(e.machineryType)} – {e.ownerName}</li>)}</ul>}
            </div>
            {view.noCoords.length > 0 && <div className="card flat"><h3>No map coordinates</h3><ul className="small" style={{ paddingLeft: 18, margin: 0 }}>{view.noCoords.map((n) => <li key={n}>{n}</li>)}</ul></div>}
          </aside>
        </div>
      )}
    </div>
  )
}
