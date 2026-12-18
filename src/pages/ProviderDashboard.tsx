import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Star, Users } from 'lucide-react'
import { store } from '../services/repositories'
import { useStaff } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import type { Feedback, ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import { Alert, Busy, ConfirmDialog, Empty, ErrorBox, Loading, PageHeader, Stat, Tabs, UrgencyBadge } from '../components/common'
import { RequestCard, RequestSummaryList, landText } from '../components/common/RequestParts'
import { matchRequestsForProvider, type MatchResult } from '../features/requests/requestMatching'
import { computeDemandGroups, groupForRequest } from '../features/requests/demandGrouping'
import { machineryLabel, operationLabel } from '../data/machineryCategories'
import { formatDate } from '../utils/dateUtils'

type Tab = 'incoming' | 'groups' | 'jobs' | 'history' | 'profile'

export default function ProviderDashboard() {
  const staff = useStaff()
  const uid = staff.user!.uid
  const p = staff.profile!
  const [tab, setTab] = useState<Tab>('incoming')
  const reqs = useSub<ServiceRequest[]>(staff.canOperate ? (cb, e) => store.subscribeRequests({ role: 'provider', uid }, cb, e) : null, [uid, staff.canOperate])
  const eq = useSub<Equipment[]>((cb, e) => store.subscribeEquipment({ role: 'owner', uid }, cb, e), [uid])
  const fb = useSub<Feedback[]>((cb, e) => store.subscribeFeedback({ role: 'provider', uid }, cb, e), [uid])

  const groups = useMemo(() => computeDemandGroups(reqs.data ?? []), [reqs.data])
  const matches = useMemo(() => matchRequestsForProvider(reqs.data ?? [], eq.data ?? [], uid), [reqs.data, eq.data, uid])
  const myTypes = new Set((eq.data ?? []).filter((e) => e.availabilityStatus === 'available').map((e) => e.machineryType))
  const myGroups = groups.filter((g) => myTypes.has(g.machineryType) && g.requests.some((r) => !r.declinedProviderUids.includes(uid)))
  const jobs = (reqs.data ?? []).filter((r) => r.assignedProviderUid === uid && ['quoted', 'accepted', 'scheduled', 'in_progress'].includes(r.status))
  const history = (reqs.data ?? []).filter((r) => r.assignedProviderUid === uid && ['completed', 'cancelled'].includes(r.status))
  const avg = fb.data && fb.data.length ? fb.data.reduce((s, f) => s + f.rating, 0) / fb.data.length : null

  return (
    <div className="container page">
      <PageHeader title={p.businessName} subtitle={`Provider dashboard · ${p.village}`} actions={staff.canOperate ? <Link className="btn" to="/provider/equipment">Manage machinery</Link> : undefined} />
      {!staff.canOperate && (
        <Alert kind={p.approvalStatus === 'pending' ? 'warn' : 'error'}>
          {p.approvalStatus === 'pending' && <>Your registration is <strong>pending approval</strong>. An administrator must approve it before you can list machinery, see requests and quote.</>}
          {p.approvalStatus === 'rejected' && <>Your registration was <strong>rejected</strong>. Please contact the FPO administrator.</>}
          {p.approvalStatus === 'suspended' && <>Your account is <strong>suspended</strong>. Please contact the FPO administrator.</>}
        </Alert>
      )}
      {staff.canOperate && (
        <>
          <div className="grid cols-4" style={{ marginBottom: 20 }}>
            <Stat n={matches.length} label="Matching requests" />
            <Stat n={myGroups.length} label="Shared-demand groups" />
            <Stat n={jobs.length} label="Active jobs" />
            <Stat n={avg ? avg.toFixed(1) + ' ★' : '—'} label={`Average rating (${fb.data?.length ?? 0})`} />
          </div>
          {(eq.data ?? []).filter((e) => e.availabilityStatus === 'available').length === 0 && !eq.loading && <Alert kind="warn">You have no <em>available</em> machinery listed, so no requests match. <Link to="/provider/equipment">Add or enable equipment</Link>.</Alert>}
          <Tabs label="Provider sections" value={tab} onChange={setTab} tabs={[
            { id: 'incoming', label: `Incoming requests (${matches.length})` }, { id: 'groups', label: `Shared demand (${myGroups.length})` },
            { id: 'jobs', label: `My jobs (${jobs.length})` }, { id: 'history', label: 'History' }, { id: 'profile', label: 'Profile' }]} />
          {reqs.error && <ErrorBox message={reqs.error} />}
          {(reqs.loading || eq.loading) ? <Loading /> : (
            <>
              {tab === 'incoming' && (matches.length === 0 ? <Empty title="No matching requests right now">Requests appear here when a farmer needs a machine category you have available.</Empty> : <div className="grid cols-2">{matches.map((m) => <MatchCard key={m.request.id} m={m} uid={uid} name={p.businessName} groups={groups} />)}</div>)}
              {tab === 'groups' && <GroupsTab groups={myGroups} />}
              {tab === 'jobs' && (jobs.length === 0 ? <Empty title="No active jobs">Quotes you send and accepted jobs show up here.</Empty> : <div className="grid cols-2">{jobs.map((r) => <JobCard key={r.id} r={r} uid={uid} />)}</div>)}
              {tab === 'history' && (history.length === 0 ? <Empty title="No completed services yet" /> : <div className="grid cols-2">{history.map((r) => {
                const f = fb.data?.find((x) => x.requestId === r.id)
                return <RequestCard key={r.id} r={r}>{f && <div><Star size={14} fill="var(--amber)" color="var(--amber)" style={{ verticalAlign: '-2px' }} /> {f.rating}/5 {f.comment && <span className="muted">“{f.comment}”</span>}</div>}</RequestCard>
              })}</div>)}
              {tab === 'profile' && <div className="card flat" style={{ maxWidth: 600 }}><dl className="kv"><dt>Owner</dt><dd>{p.displayName}</dd><dt>Business</dt><dd>{p.businessName}</dd><dt>Email</dt><dd>{p.email}</dd><dt>Contact</dt><dd>{p.phoneNumber}</dd><dt>Village</dt><dd>{p.village}</dd><dt>Service area</dt><dd>{p.serviceArea}</dd><dt>Status</dt><dd>{p.approvalStatus}</dd></dl></div>}
            </>
          )}
        </>
      )}
    </div>
  )
}

function MatchCard({ m, uid, name, groups }: { m: MatchResult; uid: string; name: string; groups: ReturnType<typeof computeDemandGroups> }) {
  const r = m.request
  const [amount, setAmount] = useState(m.equipment.rateUnit === 'acre' ? String(Math.round(m.equipment.rateAmount * (r.landUnit === 'acre' ? r.landArea : r.landArea * 2.47105))) : '')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [decline, setDecline] = useState(false)
  const quote = async () => {
    setBusy(true); setErr(null)
    try { await store.submitQuote(r.id, { uid, name }, Number(amount), msg || null) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const doDecline = async () => { setDecline(false); try { await store.declineRequest(r.id, uid) } catch (e) { setErr((e as Error).message) } }
  return (
    <RequestCard r={r} group={groupForRequest(groups, r.id)}>
      <div className="small"><strong>Why it matches (score {m.score}):</strong> <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{m.reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>
      <div className="small muted">Your machine: {m.equipment.model} · ≈ ₹{m.equipment.rateAmount}/{m.equipment.rateUnit}{r.budgetAmount != null && <> · Farmer budget ₹{r.budgetAmount.toLocaleString('en-IN')}</>}</div>
      <div className="form-grid" style={{ marginTop: 6 }}>
        <div className="field" style={{ margin: 0 }}><label htmlFor={`q-${r.id}`}>Your quote (₹, total)</label><input id={`q-${r.id}`} type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor={`m-${r.id}`}>Message (optional)</label><input id={`m-${r.id}`} type="text" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={200} /></div>
      </div>
      {err && <Alert kind="error">{err}</Alert>}
      <div className="row">
        <button className="btn sm" disabled={busy || !(Number(amount) > 0)} onClick={quote}>{busy ? <Busy label="Sending…" /> : 'Accept & send quote'}</button>
        <button className="btn sm secondary danger" disabled={busy} onClick={() => setDecline(true)}>Reject</button>
      </div>
      <ConfirmDialog open={decline} title="Reject this request?" danger confirmLabel="Reject" onConfirm={doDecline} onCancel={() => setDecline(false)}>It will be hidden from your list. Other providers can still respond.</ConfirmDialog>
    </RequestCard>
  )
}

function JobCard({ r, uid }: { r: ServiceRequest; uid: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const next: Record<string, { to: 'scheduled' | 'in_progress' | 'completed'; label: string }[]> = {
    accepted: [{ to: 'scheduled', label: 'Mark scheduled' }, { to: 'in_progress', label: 'Start work' }],
    scheduled: [{ to: 'in_progress', label: 'Start work' }],
    in_progress: [{ to: 'completed', label: 'Mark completed' }],
  }
  const go = async (to: 'scheduled' | 'in_progress' | 'completed') => { setBusy(true); setErr(null); try { await store.updateServiceStatus(r.id, uid, to) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  return (
    <RequestCard r={r}>
      <RequestSummaryList r={r} />
      {r.status === 'quoted' && <Alert kind="info"><Clock size={14} style={{ verticalAlign: '-2px' }} /> Waiting for the farmer to accept your quote.</Alert>}
      {err && <Alert kind="error">{err}</Alert>}
      <div className="row">{(next[r.status] ?? []).map((n) => <button key={n.to} className="btn sm" disabled={busy} onClick={() => go(n.to)}>{n.label}</button>)}</div>
    </RequestCard>
  )
}

function GroupsTab({ groups }: { groups: ReturnType<typeof computeDemandGroups> }) {
  if (!groups.length) return <Empty title="No shared-demand opportunities">When several nearby farmers ask for the same machine and work in a similar time window, they are grouped here.</Empty>
  return (
    <div className="grid cols-2">
      {groups.map((g) => (
        <article key={g.id} className={`card ${g.hasEmergency ? 'accent-rust' : 'accent-amber'}`}>
          <h3><Users size={18} style={{ verticalAlign: '-3px' }} /> {g.requests.length} farmers · {machineryLabel(g.machineryType)} · {operationLabel(g.operation)}</h3>
          <p className="muted small">Potential shared-demand opportunity – <strong>not confirmed</strong>. Each farmer must be quoted and accepted individually.</p>
          <p style={{ margin: 0 }}>Villages: {g.villages.join(', ')}<br />Window: {formatDate(g.dateFrom)} – {formatDate(g.dateTo)}<br />Total ≈ {g.totalAreaAcres} acres</p>
          <ul className="small" style={{ paddingLeft: 18 }}>{g.requests.map((r) => <li key={r.id}>{r.village} · {landText(r)} · {formatDate(r.requiredDate)} <UrgencyBadge urgency={r.urgency} /></li>)}</ul>
          <p className="small muted">Respond to each request from the “Incoming requests” tab.</p>
        </article>
      ))}
    </div>
  )
}
