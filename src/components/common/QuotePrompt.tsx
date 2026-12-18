import { useState } from 'react'
import { store } from '../../services/repositories'
import type { ServiceRequest } from '../../types/request'
import { Alert, Busy } from './index'

/** Farmer sees the provider's quotation and accepts or rejects it. */
export function QuotePrompt({ r, farmerUid, compact }: { r: ServiceRequest; farmerUid: string; compact?: boolean }) {
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const act = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'reject'); setErr(null)
    try { await store.respondToQuote(r.id, farmerUid, accept) } catch (e) { setErr((e as Error).message) } finally { setBusy(null) }
  }
  return (
    <div className="alert warn" style={{ margin: 0 }}>
      <strong>{r.assignedProviderName ?? 'A provider'}</strong> quoted <strong>₹{r.providerQuoteAmount?.toLocaleString('en-IN')}</strong>
      {r.providerQuoteMessage && !compact && <p style={{ margin: '4px 0' }}>“{r.providerQuoteMessage}”</p>}
      {r.providerQuoteMessage && compact && <> – “{r.providerQuoteMessage}”</>}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn sm" disabled={!!busy} onClick={() => act(true)}>{busy === 'accept' ? <Busy label="Accepting…" /> : 'Accept quote'}</button>
        <button className="btn sm secondary danger" disabled={!!busy} onClick={() => act(false)}>{busy === 'reject' ? <Busy label="Declining…" /> : 'Decline'}</button>
      </div>
      {err && <Alert kind="error">{err}</Alert>}
    </div>
  )
}
