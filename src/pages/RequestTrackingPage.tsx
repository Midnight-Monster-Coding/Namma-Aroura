import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { store } from '../services/repositories'
import { useFarmerUid } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import type { Feedback, ServiceRequest } from '../types/request'
import { Alert, Busy, ConfirmDialog, Empty, ErrorBox, Loading, PageHeader, StatusBadge, UrgencyBadge } from '../components/common'
import { GroupNote, RequestSummaryList } from '../components/common/RequestParts'
import { QuotePrompt } from '../components/common/QuotePrompt'
import { computeDemandGroups, groupForRequest } from '../features/requests/demandGrouping'
import { formatDateTime } from '../utils/dateUtils'

const STEPS: { id: ServiceRequest['status']; label: string }[] = [
  { id: 'open', label: 'Request submitted' }, { id: 'quoted', label: 'Quote received' }, { id: 'accepted', label: 'Quote accepted' },
  { id: 'scheduled', label: 'Service scheduled' }, { id: 'in_progress', label: 'In progress' }, { id: 'completed', label: 'Completed' },
]
const ORDER = ['open', 'reviewing', 'quoted', 'accepted', 'scheduled', 'in_progress', 'completed']

export default function RequestTrackingPage() {
  const { id } = useParams()
  const loc = useLocation()
  const { uid } = useFarmerUid()
  const all = useSub<ServiceRequest[]>(uid ? (cb, e) => store.subscribeRequests({ role: 'farmer', uid }, cb, e) : null, [uid])
  const fb = useSub<Feedback[]>(uid ? (cb, e) => store.subscribeFeedback({ role: 'farmer', uid }, cb, e) : null, [uid])
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')

  if (!uid || all.loading) return <div className="container page"><Loading /></div>
  if (all.error) return <div className="container page"><ErrorBox message={all.error} /></div>
  const r = all.data?.find((x) => x.id === id)
  if (!r) return <div className="container page"><Empty title="Request not found" action={<Link className="btn" to="/farmer">My requests</Link>}>It may belong to a different browser/device session.</Empty></div>
  const group = groupForRequest(computeDemandGroups(all.data ?? []), r.id)
  const idx = ORDER.indexOf(r.status)
  const given = fb.data?.find((f) => f.requestId === r.id)

  const cancel = async () => {
    setBusy(true); setErr(null)
    try { await store.cancelRequest(r.id, { uid, role: 'farmer' }); setConfirmCancel(false) } catch (e) { setErr((e as Error).message); setConfirmCancel(false) } finally { setBusy(false) }
  }
  const sendFeedback = async () => {
    setBusy(true); setErr(null)
    try { await store.submitFeedback({ requestId: r.id, farmerUid: uid, providerUid: r.assignedProviderUid!, rating, comment: comment.trim() || null }) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="container page stack" style={{ maxWidth: 900 }}>
      <PageHeader title="Request status" subtitle={<span className="mono small">{r.id}</span>} actions={<><UrgencyBadge urgency={r.urgency} /><StatusBadge status={r.status} /></>} />
      {(loc.state as { justCreated?: boolean } | null)?.justCreated && <Alert kind="ok"><strong>Your request has been saved.</strong> Nearby providers can now see it. Availability is not guaranteed.</Alert>}
      {err && <ErrorBox message={err} />}
      <GroupNote group={group} requestId={r.id} />

      <div className="grid cols-2">
        <section className="card flat"><h3>Details</h3><RequestSummaryList r={r} /></section>
        <section className="card flat">
          <h3>Progress</h3>
          {r.status === 'cancelled' ? <p><StatusBadge status="cancelled" /> This request was cancelled on {formatDateTime(r.updatedAt)}.</p> : (
            <ol className="timeline">
              {STEPS.map((s) => {
                const si = ORDER.indexOf(s.id)
                const cls = idx > si || (idx === si && s.id === 'completed') ? 'done' : idx === si ? 'now done' : ''
                return <li key={s.id} className={cls}>{s.label}</li>
              })}
            </ol>
          )}
          {r.status === 'open' && <p className="small muted">Waiting for a provider to respond.</p>}
        </section>
      </div>

      {r.status === 'quoted' && <QuotePrompt r={r} farmerUid={uid} />}
      {['accepted', 'scheduled', 'in_progress'].includes(r.status) && <Alert kind="info">Assigned to <strong>{r.assignedProviderName}</strong> at ₹{r.providerQuoteAmount?.toLocaleString('en-IN')}. Payment is handled directly between you and the provider (not in this prototype).</Alert>}

      {r.status === 'completed' && (
        <section className="card flat">
          <h3>Rate this service</h3>
          {given ? <p>Thank you – you rated {'★'.repeat(given.rating)}{'☆'.repeat(5 - given.rating)}{given.comment ? ` “${given.comment}”` : ''}</p> : (
            <>
              <div className="stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={n <= rating ? 'on' : ''} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)}>★</button>)}</div>
              <div className="field"><label htmlFor="c">Comment (optional)</label><textarea id="c" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} /></div>
              <button className="btn" disabled={!rating || busy} onClick={sendFeedback}>{busy ? <Busy label="Saving…" /> : 'Submit feedback'}</button>
            </>
          )}
        </section>
      )}

      {['open', 'reviewing', 'quoted', 'accepted', 'scheduled'].includes(r.status) && <div><button className="btn secondary danger" onClick={() => setConfirmCancel(true)}>Cancel this request</button></div>}
      <ConfirmDialog open={confirmCancel} title="Cancel this request?" danger confirmLabel={busy ? 'Cancelling…' : 'Yes, cancel'} onConfirm={cancel} onCancel={() => setConfirmCancel(false)}>Providers will no longer see it.</ConfirmDialog>
      <p><Link to="/farmer">← My requests</Link></p>
    </div>
  )
}
