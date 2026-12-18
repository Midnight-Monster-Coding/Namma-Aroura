import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Mic, Tractor } from 'lucide-react'
import { store } from '../services/repositories'
import { useFarmerUid } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import { Alert, Empty, ErrorBox, Loading, PageHeader, StatusBadge } from '../components/common'
import { RequestCard } from '../components/common/RequestParts'
import { computeDemandGroups, groupForRequest } from '../features/requests/demandGrouping'
import { machineryLabel } from '../data/machineryCategories'
import { VILLAGES } from '../data/villageData'
import type { ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import { QuotePrompt } from '../components/common/QuotePrompt'

export default function FarmerDashboard() {
  const { uid, error: uidError } = useFarmerUid()
  const mine = useSub<ServiceRequest[]>(uid ? (cb, e) => store.subscribeRequests({ role: 'farmer', uid }, cb, e) : null, [uid])
  const equip = useSub<Equipment[]>(uid ? (cb, e) => store.subscribeEquipment({ role: 'all' }, cb, e) : null, [uid])
  // community-demand: farmers can only read their own requests in Firebase mode, so groups are computed from what they can see
  const groups = useMemo(() => computeDemandGroups(mine.data ?? []), [mine.data])
  const [village, setVillage] = useState('Junnar')
  const near = (equip.data ?? []).filter((e) => e.availabilityStatus === 'available' && (e.village === village || e.serviceVillages.includes(village)))
  const requests = [...(mine.data ?? [])].sort((a, b) => b.createdAt - a.createdAt)
  const pendingQuotes = requests.filter((r) => r.status === 'quoted')

  return (
    <div className="container page stack">
      <PageHeader title="Farmer home" subtitle="Request machinery and track your requests." />
      <section className="card" style={{ background: 'var(--forest)', color: 'var(--paper)' }}>
        <h2 style={{ color: 'var(--paper)' }}>Request Agricultural Machinery</h2>
        <div className="row">
          <Link className="btn amber lg" to="/voice-request"><Mic size={24} /> Talk to Namma Aroura</Link>
          <Link className="btn secondary lg" to="/request" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }}><FileText size={22} /> Fill a request manually</Link>
        </div>
      </section>

      {uidError && <ErrorBox message={uidError} title="Could not start a farmer session" />}
      {pendingQuotes.length > 0 && <Alert kind="warn"><strong>{pendingQuotes.length} quotation{pendingQuotes.length > 1 ? 's' : ''} waiting for your decision.</strong></Alert>}

      <section>
        <h2>My requests</h2>
        {uidError ? null : mine.loading || !uid ? <Loading /> : mine.error ? <ErrorBox message={mine.error} /> : requests.length === 0 ? (
          <Empty title="No requests yet" action={<Link className="btn" to="/voice-request">Make your first request</Link>}>Your requests will appear here with their current status.</Empty>
        ) : (
          <div className="grid cols-2">
            {requests.map((r) => (
              <RequestCard key={r.id} r={r} group={groupForRequest(groups, r.id)} to={`/requests/${r.id}`}>
                {r.status === 'quoted' && <QuotePrompt r={r} farmerUid={uid!} compact />}
              </RequestCard>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2><Tractor size={22} style={{ verticalAlign: '-3px' }} /> Machinery available near you</h2>
        <div className="field" style={{ maxWidth: 320 }}>
          <label htmlFor="v">Village</label>
          <select id="v" value={village} onChange={(e) => setVillage(e.target.value)}>{VILLAGES.map((v) => <option key={v.id}>{v.name}</option>)}</select>
        </div>
        {equip.error ? <ErrorBox message={equip.error} /> : equip.loading ? <Loading /> : near.length === 0 ? (
          <Empty title={`No listed machinery for ${village} right now`}>Owners may still respond to your request.</Empty>
        ) : (
          <div className="grid cols-3">
            {near.map((e) => (
              <div key={e.id} className="card flat">
                <h3>{machineryLabel(e.machineryType)} <span className="muted small">· {e.model}</span></h3>
                <p className="small muted">{e.ownerName} · {e.village}</p>
                <p style={{ margin: 0 }}><strong>≈ ₹{e.rateAmount.toLocaleString('en-IN')} / {e.rateUnit}</strong> {e.isDemo && <span className="badge demo">Sample</span>}</p>
                <p className="small muted" style={{ marginTop: 6 }}>Listed as available. Final availability is confirmed by the owner.</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
