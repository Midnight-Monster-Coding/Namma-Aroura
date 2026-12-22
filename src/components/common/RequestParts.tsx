import { Link } from 'react-router-dom'
import { MapPin, Users } from 'lucide-react'
import type { ServiceRequest } from '../../types/request'
import { machineryLabel, operationLabel, STATUS_LABEL } from '../../data/machineryCategories'
import { formatDate, formatDateTime } from '../../utils/dateUtils'
import type { DemandGroup } from '../../features/requests/demandGrouping'
import { nearbyFarmerCount } from '../../features/requests/demandGrouping'
import { DemoTag, StatusBadge, UrgencyBadge } from './index'

export const landText = (r: Pick<ServiceRequest, 'landArea' | 'landUnit'>) => `${r.landArea} ${r.landUnit}${r.landArea === 1 ? '' : 's'}`

export function RequestSummaryList({ r }: { r: ServiceRequest }) {
  return (
    <dl className="kv">
      <dt>Machinery</dt><dd>{machineryLabel(r.machineryType)}</dd>
      <dt>Operation</dt><dd>{operationLabel(r.operation)}</dd>
      <dt>Village</dt><dd>{r.place ? `${r.place.villageName}, ${r.place.subDistrictName}, ${r.place.districtName}, ${r.place.stateName}` : r.village}{!r.villageMatched && <span className="muted small"> (not in the official village list – awaiting administrator review)</span>}</dd>
      <dt>Land</dt><dd>{landText(r)}</dd>
      <dt>Needed</dt><dd>{formatDate(r.requiredDate)}{r.dateNote === 'within_few_days' ? ' (within a few days)' : ''}</dd>
      <dt>Budget</dt><dd>{r.budgetAmount != null ? `₹${r.budgetAmount.toLocaleString('en-IN')}` : 'Not given'}</dd>
      {r.farmerName && <><dt>Farmer</dt><dd>{r.farmerName}</dd></>}
      <dt>Submitted via</dt><dd>{r.source === 'browser_voice' ? 'Browser voice call' : 'Web form'}</dd>
    </dl>
  )
}

export function GroupNote({ group, requestId }: { group?: DemandGroup; requestId: string }) {
  const n = nearbyFarmerCount(group)
  if (!group || n < 1) return null
  return (
    <div className="alert warn" style={{ margin: 0 }}>
      <Users size={15} style={{ verticalAlign: '-2px' }} /> <strong>{n + 1} farmers nearby need this machinery</strong> ({group.villages.join(', ')}). This is only a <em>potential</em> shared-demand opportunity – nothing is confirmed until a provider accepts.
    </div>
  )
}

export function RequestCard({ r, group, to, children }: { r: ServiceRequest; group?: DemandGroup; to?: string; children?: React.ReactNode }) {
  return (
    <article className={`card req ${r.urgency === 'emergency' ? 'accent-rust' : r.urgency === 'high' ? 'accent-amber' : ''}`}>
      <header>
        <h3>{machineryLabel(r.machineryType)} · {operationLabel(r.operation)}</h3>
        <div className="row" style={{ gap: 6 }}>{r.isDemo && <DemoTag />}<UrgencyBadge urgency={r.urgency} /><StatusBadge status={r.status} /></div>
      </header>
      <div className="muted small"><MapPin size={14} style={{ verticalAlign: '-2px' }} /> {r.place ? `${r.place.villageName} (${r.place.subDistrictName}, ${r.place.districtName})` : r.village} · {landText(r)} · needed {formatDate(r.requiredDate)}</div>
      {r.providerQuoteAmount != null && r.status !== 'open' && <div><strong>Quote:</strong> ₹{r.providerQuoteAmount.toLocaleString('en-IN')} {r.assignedProviderName && <span className="muted">by {r.assignedProviderName}</span>}</div>}
      <GroupNote group={group} requestId={r.id} />
      {children}
      <div className="row between small muted">
        <span>Updated {formatDateTime(r.updatedAt)} · {STATUS_LABEL[r.status]}</span>
        {to && <Link to={to}>Details →</Link>}
      </div>
    </article>
  )
}
