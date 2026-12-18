import { useMemo, useState } from 'react'
import { Check, Pause, X } from 'lucide-react'
import { store } from '../services/repositories'
import { IS_DEMO } from '../services/config'
import { useSub } from '../hooks/useSub'
import type { MachineryType, RequestStatus, ServiceRequest, Urgency } from '../types/request'
import type { Equipment } from '../types/equipment'
import type { ApprovalStatus, UserProfile } from '../types/provider'
import { Alert, ConfirmDialog, DemoTag, Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge, Tabs, UrgencyBadge } from '../components/common'
import { landText } from '../components/common/RequestParts'
import { CategoryDemandChart, DemandSupplyChart, MonthlyChart, UrgencyChart, VillageChart } from '../components/charts/Charts'
import { computeMetrics, demandByCategory, demandVsSupply, monthlyActivity, requestsByVillage, urgencyDistribution } from '../features/admin/adminService'
import { computeDemandGroups } from '../features/requests/demandGrouping'
import { MACHINERY, machineryLabel, operationLabel, STATUS_LABEL } from '../data/machineryCategories'
import { VILLAGES } from '../data/villageData'
import { formatDate, formatDateTime } from '../utils/dateUtils'

type Tab = 'overview' | 'requests' | 'providers' | 'machinery' | 'groups'

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview')
  const reqs = useSub<ServiceRequest[]>((cb, e) => store.subscribeRequests({ role: 'admin' }, cb, e), [])
  const eq = useSub<Equipment[]>((cb, e) => store.subscribeEquipment({ role: 'admin' }, cb, e), [])
  const provs = useSub<UserProfile[]>((cb, e) => store.subscribeProfiles(cb, e), [])
  const requests = reqs.data ?? []
  const equipment = eq.data ?? []
  const providers = provs.data ?? []
  const metrics = useMemo(() => computeMetrics(requests, equipment, providers), [requests, equipment, providers])
  const groups = useMemo(() => computeDemandGroups(requests), [requests])
  const loading = reqs.loading || eq.loading || provs.loading
  const error = reqs.error || eq.error || provs.error
  const hasSample = requests.some((r) => r.isDemo) || equipment.some((e) => e.isDemo)

  return (
    <div className="container page">
      <PageHeader title="Admin / FPO dashboard" subtitle="Whole-network monitoring for Junnar Taluka" />
      {IS_DEMO && hasSample && <Alert kind="warn"><strong>Sample data — not live field measurements.</strong> Figures include fictional demo records (marked “Sample”) plus anything you created in this browser.</Alert>}
      {error && <ErrorBox message={error} />}
      <Tabs label="Admin sections" value={tab} onChange={setTab} tabs={[
        { id: 'overview', label: 'Overview' }, { id: 'requests', label: `Requests (${requests.length})` },
        { id: 'providers', label: `Providers${metrics.pendingProviders ? ` (${metrics.pendingProviders} pending)` : ''}` }, { id: 'machinery', label: `Machinery (${equipment.length})` }, { id: 'groups', label: `Demand groups (${groups.length})` }]} />
      {loading ? <Loading /> : (
        <>
          {tab === 'overview' && <Overview m={metrics} requests={requests} equipment={equipment} />}
          {tab === 'requests' && <Requests requests={requests} />}
          {tab === 'providers' && <Providers providers={providers} equipment={equipment} />}
          {tab === 'machinery' && <Machinery equipment={equipment} providers={providers} />}
          {tab === 'groups' && <Groups groups={groups} />}
        </>
      )}
    </div>
  )
}

function Overview({ m, requests, equipment }: { m: ReturnType<typeof computeMetrics>; requests: ServiceRequest[]; equipment: Equipment[] }) {
  const emergencies = requests.filter((r) => r.urgency === 'emergency' && !['completed', 'cancelled'].includes(r.status))
  return (
    <div className="stack">
      <div className="grid cols-4">
        <Stat n={m.totalRequests} label="Total requests" /><Stat n={m.openRequests} label="Open requests" />
        <Stat n={m.emergencyRequests} label="Active emergency requests" tone={m.emergencyRequests ? 'rust' : undefined} /><Stat n={m.completedServices} label="Completed services" />
        <Stat n={m.registeredProviders} label="Approved providers" /><Stat n={m.activeListings} label="Active machinery listings" />
        <Stat n={m.unfulfilled} label="Unfulfilled demand" /><Stat n={m.overdue} label="…of which past required date" tone={m.overdue ? 'rust' : undefined} />
      </div>
      {emergencies.length > 0 && (
        <section className="card accent-rust"><h3>Emergency requests</h3>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{emergencies.map((r) => <li key={r.id}><strong>{machineryLabel(r.machineryType)}</strong> – {operationLabel(r.operation)} in {r.village}, needed {formatDate(r.requiredDate)} · <StatusBadge status={r.status} /></li>)}</ul>
        </section>
      )}
      <div className="grid cols-2">
        <CategoryDemandChart data={demandByCategory(requests)} />
        <DemandSupplyChart data={demandVsSupply(requests, equipment)} />
        <VillageChart data={requestsByVillage(requests)} />
        <MonthlyChart data={monthlyActivity(requests)} />
        <UrgencyChart data={urgencyDistribution(requests)} />
      </div>
    </div>
  )
}

function Requests({ requests }: { requests: ServiceRequest[] }) {
  const [village, setVillage] = useState('')
  const [machinery, setMachinery] = useState<'' | MachineryType>('')
  const [urgency, setUrgency] = useState<'' | Urgency>('')
  const [status, setStatus] = useState<'' | RequestStatus | 'unfulfilled'>('')
  const [cancel, setCancel] = useState<ServiceRequest | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const villages = [...new Set(requests.map((r) => r.village))].sort()
  const rows = requests.filter((r) => (!village || r.village === village) && (!machinery || r.machineryType === machinery) && (!urgency || r.urgency === urgency) && (!status || (status === 'unfulfilled' ? ['open', 'reviewing', 'quoted'].includes(r.status) : r.status === status))).sort((a, b) => b.createdAt - a.createdAt)
  const doCancel = async () => { if (!cancel) return; try { await store.cancelRequest(cancel.id, { uid: 'admin', role: 'admin' }) } catch (e) { setErr((e as Error).message) } setCancel(null) }
  return (
    <div className="stack">
      {err && <ErrorBox message={err} />}
      <div className="form-grid">
        <div className="field"><label htmlFor="fv">Village</label><select id="fv" value={village} onChange={(e) => setVillage(e.target.value)}><option value="">All</option>{villages.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="fm">Machinery</label><select id="fm" value={machinery} onChange={(e) => setMachinery(e.target.value as MachineryType | '')}><option value="">All</option>{MACHINERY.map((m) => <option key={m.id} value={m.id}>{m.label['en-IN']}</option>)}</select></div>
        <div className="field"><label htmlFor="fu">Urgency</label><select id="fu" value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency | '')}><option value="">All</option><option value="normal">Normal</option><option value="high">Urgent</option><option value="emergency">Emergency</option></select></div>
        <div className="field"><label htmlFor="fs">Status</label><select id="fs" value={status} onChange={(e) => setStatus(e.target.value as RequestStatus | 'unfulfilled' | '')}><option value="">All</option><option value="unfulfilled">Unfulfilled (open / reviewing / quoted)</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      </div>
      <p className="muted small">{rows.length} of {requests.length} requests</p>
      {rows.length === 0 ? <Empty title="No requests match these filters" /> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Submitted</th><th>Machinery / work</th><th>Village</th><th>Land</th><th>Needed</th><th>Priority</th><th>Status</th><th>Provider</th><th>Via</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{formatDateTime(r.createdAt)} {r.isDemo && <DemoTag />}</td><td><strong>{machineryLabel(r.machineryType)}</strong><br />{operationLabel(r.operation)}</td><td>{r.village}</td><td>{landText(r)}</td><td>{formatDate(r.requiredDate)}</td>
              <td><UrgencyBadge urgency={r.urgency} /></td><td><StatusBadge status={r.status} /></td><td>{r.assignedProviderName ?? '—'}{r.providerQuoteAmount != null && <><br />₹{r.providerQuoteAmount.toLocaleString('en-IN')}</>}</td>
              <td>{r.source === 'browser_voice' ? 'Voice' : 'Form'}</td>
              <td>{['open', 'reviewing', 'quoted', 'accepted', 'scheduled'].includes(r.status) && <button className="btn sm secondary danger" onClick={() => setCancel(r)}>Cancel</button>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      <ConfirmDialog open={!!cancel} title="Cancel this request?" danger confirmLabel="Cancel request" onConfirm={doCancel} onCancel={() => setCancel(null)}>This marks the farmer’s request as cancelled.</ConfirmDialog>
    </div>
  )
}

function Providers({ providers, equipment }: { providers: UserProfile[]; equipment: Equipment[] }) {
  const [pending, setPending] = useState<{ p: UserProfile; to: ApprovalStatus } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const apply = async () => { if (!pending) return; try { await store.setApproval(pending.p.uid, pending.to) } catch (e) { setErr((e as Error).message) } setPending(null) }
  const order: Record<string, number> = { pending: 0, approved: 1, suspended: 2, rejected: 3 }
  const rows = [...providers].sort((a, b) => order[a.approvalStatus] - order[b.approvalStatus])
  if (!rows.length) return <Empty title="No provider registrations yet" />
  return (
    <div className="stack">
      {err && <ErrorBox message={err} />}
      <div className="table-wrap"><table>
        <thead><tr><th>Provider</th><th>Village / area</th><th>Contact</th><th>Machinery</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.uid}>
            <td><strong>{p.businessName}</strong> {p.isDemo && <DemoTag />}<br /><span className="muted small">{p.displayName} · {p.email}</span></td>
            <td>{p.village}<br /><span className="muted small">{p.serviceArea}</span></td><td>{p.phoneNumber}</td>
            <td>{equipment.filter((e) => e.ownerUid === p.uid).length} listings</td>
            <td><span className={`badge ${p.approvalStatus === 'approved' ? 'ok' : p.approvalStatus === 'pending' ? 'warn' : 'bad'}`}>{p.approvalStatus}</span></td>
            <td><div className="row" style={{ gap: 6 }}>
              {p.approvalStatus !== 'approved' && <button className="btn sm" onClick={() => setPending({ p, to: 'approved' })}><Check size={14} /> Approve</button>}
              {p.approvalStatus === 'pending' && <button className="btn sm secondary danger" onClick={() => setPending({ p, to: 'rejected' })}><X size={14} /> Reject</button>}
              {p.approvalStatus === 'approved' && <button className="btn sm secondary danger" onClick={() => setPending({ p, to: 'suspended' })}><Pause size={14} /> Suspend</button>}
            </div></td>
          </tr>))}</tbody>
      </table></div>
      <ConfirmDialog open={!!pending} title={`${pending?.to === 'approved' ? 'Approve' : pending?.to === 'rejected' ? 'Reject' : 'Suspend'} ${pending?.p.businessName}?`} danger={pending?.to !== 'approved'} confirmLabel="Confirm" onConfirm={apply} onCancel={() => setPending(null)}>
        {pending?.to === 'approved' ? 'They can list machinery and send quotes.' : 'Their listings stop appearing to farmers and they cannot quote.'}
      </ConfirmDialog>
    </div>
  )
}

function Machinery({ equipment, providers }: { equipment: Equipment[]; providers: UserProfile[] }) {
  if (!equipment.length) return <Empty title="No machinery registered yet" />
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Machinery</th><th>Owner</th><th>Village</th><th>Serves</th><th>Rate</th><th>Availability</th></tr></thead>
      <tbody>{equipment.map((e) => (
        <tr key={e.id}><td><strong>{machineryLabel(e.machineryType)}</strong><br />{e.model} {e.isDemo && <DemoTag />}</td><td>{e.ownerName}{!e.ownerApproved && <><br /><span className="badge bad">owner not approved</span></>}</td><td>{e.village}</td><td>{e.serviceVillages.join(', ') || '—'}</td>
          <td>₹{e.rateAmount.toLocaleString('en-IN')}/{e.rateUnit}</td><td><span className={`badge ${e.availabilityStatus === 'available' ? 'ok' : 'warn'}`}>{e.availabilityStatus}</span></td></tr>))}</tbody>
    </table><span className="sr-only">{providers.length} providers</span></div>
  )
}

function Groups({ groups }: { groups: ReturnType<typeof computeDemandGroups> }) {
  if (!groups.length) return <Empty title="No community demand groups">Groups appear when 2+ nearby farmers need the same machinery for the same work within about 3 days.</Empty>
  return (
    <div className="grid cols-2">
      {groups.map((g) => (
        <article key={g.id} className={`card ${g.hasEmergency ? 'accent-rust' : 'accent-amber'}`}>
          <h3>{g.requests.length} farmers · {machineryLabel(g.machineryType)} · {operationLabel(g.operation)}</h3>
          <p className="small muted">Potential shared-demand opportunity – not a confirmed booking.</p>
          <p>Villages: {g.villages.join(', ')}<br />Window: {formatDate(g.dateFrom)} – {formatDate(g.dateTo)} · ≈ {g.totalAreaAcres} acres</p>
          <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>{g.requests.map((r) => <li key={r.id}>{r.village} · {landText(r)} · <StatusBadge status={r.status} /></li>)}</ul>
        </article>
      ))}
    </div>
  )
}
