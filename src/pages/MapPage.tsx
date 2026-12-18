import { useMemo, useState } from 'react'
import { store } from '../services/repositories'
import { IS_DEMO } from '../services/config'
import { useFarmerUid, useStaff } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import type { ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import { Alert, ErrorBox, Loading, PageHeader, UrgencyBadge } from '../components/common'
import { JunnarMap, type Marker } from '../components/maps/JunnarMap'
import { findVillageByName } from '../data/villageData'
import { machineryLabel, operationLabel } from '../data/machineryCategories'
import { computeDemandGroups } from '../features/requests/demandGrouping'
import { isValidCoord } from '../utils/distanceUtils'
import { formatDate } from '../utils/dateUtils'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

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

  const { markers, noLocation, byVillage } = useMemo(() => {
    const ms: Marker[] = []
    const noLoc: { kind: string; text: string }[] = []
    const active = (reqs.data ?? []).filter((r) => ['open', 'reviewing', 'quoted'].includes(r.status))
    const villages = new Map<string, ServiceRequest[]>()
    active.forEach((r) => villages.set(r.village, [...(villages.get(r.village) ?? []), r]))
    const bv: { village: string; reqs: ServiceRequest[]; eq: Equipment[] }[] = []
    for (const [name, list] of villages) {
      const v = findVillageByName(name)
      const pt = v ? { lat: v.lat, lng: v.lng } : r0(list[0])
      bv.push({ village: name, reqs: list, eq: [] })
      if (!isValidCoord(pt)) { noLoc.push({ kind: 'Demand', text: `${name}: ${list.length} request(s) – village not in map dataset` }); continue }
      const urgent = list.some((r) => r.urgency !== 'normal')
      const detail = list.map((r) => `${esc(machineryLabel(r.machineryType))} – ${esc(operationLabel(r.operation))}, ${formatDate(r.requiredDate)}${r.urgency === 'emergency' ? ' (EMERGENCY)' : ''}`).join('<br/>')
      if (show.demand) ms.push({ id: `d-${name}`, lat: pt.lat, lng: pt.lng, kind: list.some((r) => r.urgency === 'emergency') ? 'urgent' : 'farmer', label: String(list.length), html: `<strong>${esc(name)}</strong> – ${list.length} open request(s)${urgent ? ' · priority' : ''}<br/>${detail}<br/><em>Village centre, not an exact farm location.</em>` })
    }
    if (show.groups) computeDemandGroups(active).forEach((g) => {
      const v = findVillageByName(g.villages[0]); if (!v) return
      ms.push({ id: g.id, lat: v.lat + 0.012, lng: v.lng + 0.012, kind: 'group', label: String(g.requests.length), html: `<strong>Potential shared demand</strong><br/>${g.requests.length} farmers · ${esc(machineryLabel(g.machineryType))} · ${esc(operationLabel(g.operation))}<br/>${esc(g.villages.join(', '))}<br/><em>Not confirmed until a provider accepts.</em>` })
    })
    ;(eq.data ?? []).filter((e) => e.availabilityStatus === 'available').forEach((e, i) => {
      const v = findVillageByName(e.village)
      if (!v) { noLoc.push({ kind: 'Provider', text: `${e.ownerName}: ${machineryLabel(e.machineryType)} in ${e.village} – village not in map dataset` }); return }
      const jitter = ((i % 5) - 2) * 0.004
      if (show.providers) ms.push({ id: `p-${e.id}`, lat: v.lat - 0.008 + jitter, lng: v.lng + jitter, kind: 'provider', label: 'P', html: `<strong>${esc(e.ownerName)}</strong><br/>${esc(machineryLabel(e.machineryType))} · ${esc(e.model)}<br/>Available · village-level location only` })
    })
    return { markers: ms, noLocation: noLoc, byVillage: bv }
  }, [reqs.data, eq.data, show])

  const equipByVillage = useMemo(() => {
    const m = new Map<string, Equipment[]>()
    ;(eq.data ?? []).filter((e) => e.availabilityStatus === 'available').forEach((e) => m.set(e.village, [...(m.get(e.village) ?? []), e]))
    return m
  }, [eq.data])

  const scopeText = scopeKey === 'admin' ? 'all requests' : scopeKey === 'provider' ? 'open requests you can see' : 'your own requests'
  return (
    <div className="container page stack">
      <PageHeader title="Junnar Taluka map" subtitle={`Showing ${scopeText} and available machinery`} />
      {IS_DEMO && <Alert kind="warn">Locations are <strong>illustrative village-centre points</strong> from a hand-made list – not exact farmer or provider locations. Sample data is labelled “Sample” in lists.</Alert>}
      <div className="row">
        <div className="legend" aria-label="Legend">
          <span><span className="pin farmer" /> Farmer demand (count)</span><span><span className="pin urgent" /> Urgent / emergency</span><span><span className="pin provider" /> Provider machinery</span><span><span className="pin group" /> Shared-demand group</span>
        </div>
        <div className="chips">
          {(['demand', 'providers', 'groups'] as const).map((k) => <button key={k} className="chip" aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>{k === 'demand' ? 'Demand' : k === 'providers' ? 'Providers' : 'Groups'}</button>)}
        </div>
      </div>
      {(reqs.error || eq.error) && <ErrorBox message={(reqs.error || eq.error)!} />}
      {reqs.loading || eq.loading ? <Loading /> : (
        <div className="map-layout">
          <JunnarMap markers={markers} />
          <aside aria-label="List view" className="list-scroll">
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>List view</h2>
            {byVillage.length === 0 && <p className="muted">No open requests to show.</p>}
            {byVillage.map((b) => (
              <div key={b.village} className="card flat">
                <h3 style={{ marginBottom: 4 }}>{b.village}</h3>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{b.reqs.map((r) => <li key={r.id}>{machineryLabel(r.machineryType)} · {operationLabel(r.operation)} · {formatDate(r.requiredDate)} <UrgencyBadge urgency={r.urgency} /></li>)}</ul>
                {equipByVillage.get(b.village) && <p className="small muted" style={{ margin: '6px 0 0' }}>Machinery in village: {equipByVillage.get(b.village)!.map((e) => machineryLabel(e.machineryType)).join(', ')}</p>}
              </div>
            ))}
            <div className="card flat"><h3 style={{ marginBottom: 4 }}>Available machinery</h3>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{(eq.data ?? []).filter((e) => e.availabilityStatus === 'available').map((e) => <li key={e.id}>{e.village}: {machineryLabel(e.machineryType)} – {e.ownerName}</li>)}</ul>
            </div>
            {noLocation.length > 0 && <div className="card flat"><h3>Not shown on map</h3><ul className="small" style={{ paddingLeft: 18, margin: 0 }}>{noLocation.map((n) => <li key={n.text}>{n.text}</li>)}</ul></div>}
          </aside>
        </div>
      )}
    </div>
  )
}
const r0 = (r: ServiceRequest) => r.location
