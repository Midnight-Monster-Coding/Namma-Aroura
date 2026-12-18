import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { store } from '../services/repositories'
import { useStaff } from '../app/AuthContext'
import { useSub } from '../hooks/useSub'
import type { Equipment, EquipmentInput, RateUnit } from '../types/equipment'
import type { MachineryType } from '../types/request'
import { MACHINERY, machineryLabel } from '../data/machineryCategories'
import { VILLAGES } from '../data/villageData'
import { Alert, Busy, ConfirmDialog, DemoTag, Empty, ErrorBox, Field, Loading, PageHeader } from '../components/common'

const blank: EquipmentInput = { machineryType: 'tractor', model: '', description: '', village: 'Junnar', serviceVillages: [], rateAmount: 0, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null }

export default function EquipmentManagementPage() {
  const staff = useStaff()
  const uid = staff.user!.uid
  const name = staff.profile!.businessName
  const list = useSub<Equipment[]>((cb, e) => store.subscribeEquipment({ role: 'owner', uid }, cb, e), [uid])
  const [editing, setEditing] = useState<{ id?: string; data: EquipmentInput } | null>(null)
  const [del, setDel] = useState<Equipment | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const toggle = async (e: Equipment) => {
    setErr(null)
    try { await store.setEquipmentAvailability(e.id, uid, e.availabilityStatus === 'available' ? 'unavailable' : 'available') } catch (x) { setErr((x as Error).message) }
  }
  const remove = async () => { if (!del) return; try { await store.deleteEquipment(del.id, uid) } catch (x) { setErr((x as Error).message) } setDel(null) }

  return (
    <div className="container page">
      <PageHeader title="My machinery" subtitle={<Link to="/provider">← Dashboard</Link>} actions={<button className="btn" onClick={() => setEditing({ data: { ...blank, village: staff.profile!.village } })}><Plus size={18} /> Add machinery</button>} />
      {err && <ErrorBox message={err} />}
      {editing && <EquipmentForm key={editing.id ?? 'new'} initial={editing.data} id={editing.id} owner={{ uid, name }} onDone={() => setEditing(null)} />}
      {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} /> : (list.data ?? []).length === 0 ? <Empty title="No machinery listed yet">Add your first machine so matching requests can reach you.</Empty> : (
        <div className="grid cols-3">
          {list.data!.map((e) => (
            <article key={e.id} className="card flat">
              <div className="row between"><h3 style={{ margin: 0 }}>{machineryLabel(e.machineryType)}</h3>{e.isDemo && <DemoTag />}</div>
              <p style={{ margin: '4px 0' }}><strong>{e.model}</strong></p>
              <p className="small muted" style={{ margin: 0 }}>{e.village} · serves {e.serviceVillages.join(', ') || '—'}</p>
              <p style={{ margin: '6px 0' }}>≈ ₹{e.rateAmount.toLocaleString('en-IN')} / {e.rateUnit}</p>
              {(e.availableFrom || e.availableUntil) && <p className="small muted">Window: {e.availableFrom ?? '…'} → {e.availableUntil ?? '…'}</p>}
              <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={e.availabilityStatus === 'available'} onChange={() => toggle(e)} style={{ width: 22, height: 22 }} /> <span>{e.availabilityStatus === 'available' ? 'Available' : 'Unavailable'}</span></label>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn sm secondary" onClick={() => setEditing({ id: e.id, data: { machineryType: e.machineryType, model: e.model, description: e.description, village: e.village, serviceVillages: e.serviceVillages, rateAmount: e.rateAmount, rateUnit: e.rateUnit, availabilityStatus: e.availabilityStatus, availableFrom: e.availableFrom, availableUntil: e.availableUntil } })}><Pencil size={14} /> Edit</button>
                <button className="btn sm secondary danger" onClick={() => setDel(e)}><Trash2 size={14} /> Remove</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!del} title="Remove this machinery?" danger confirmLabel="Remove" onConfirm={remove} onCancel={() => setDel(null)}>{del?.model} will no longer be matched with requests.</ConfirmDialog>
    </div>
  )
}

function EquipmentForm({ initial, id, owner, onDone }: { initial: EquipmentInput; id?: string; owner: { uid: string; name: string }; onDone: () => void }) {
  const [f, setF] = useState<EquipmentInput>(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const toggleV = (v: string) => setF({ ...f, serviceVillages: f.serviceVillages.includes(v) ? f.serviceVillages.filter((x) => x !== v) : [...f.serviceVillages, v] })
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null)
    if (!f.model.trim()) return setErr('Machinery name / model is required')
    if (f.availableFrom && f.availableUntil && f.availableFrom > f.availableUntil) return setErr('Availability end date must be after the start date')
    setBusy(true)
    try { await store.saveEquipment(owner, { ...f, model: f.model.trim(), rateAmount: Number(f.rateAmount) }, id); onDone() } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="card flat" style={{ marginBottom: 20 }}>
      <h3>{id ? 'Edit machinery' : 'Add machinery'}</h3>
      {err && <Alert kind="error">{err}</Alert>}
      <div className="form-grid">
        <Field label="Category" htmlFor="e1"><select id="e1" value={f.machineryType} onChange={(e) => setF({ ...f, machineryType: e.target.value as MachineryType })}>{MACHINERY.map((m) => <option key={m.id} value={m.id}>{m.label['en-IN']}</option>)}</select></Field>
        <Field label="Name / model" htmlFor="e2"><input id="e2" type="text" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></Field>
        <Field label="Operating village" htmlFor="e3"><select id="e3" value={f.village} onChange={(e) => setF({ ...f, village: e.target.value })}>{VILLAGES.map((v) => <option key={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Approximate rate (₹)" htmlFor="e4"><input id="e4" type="number" min="0" value={f.rateAmount} onChange={(e) => setF({ ...f, rateAmount: Number(e.target.value) })} /></Field>
        <Field label="Rate unit" htmlFor="e5"><select id="e5" value={f.rateUnit} onChange={(e) => setF({ ...f, rateUnit: e.target.value as RateUnit })}><option value="acre">per acre</option><option value="hour">per hour</option><option value="day">per day</option><option value="trip">per trip</option></select></Field>
        <Field label="Available from (optional)" htmlFor="e6"><input id="e6" type="date" value={f.availableFrom ?? ''} onChange={(e) => setF({ ...f, availableFrom: e.target.value || null })} /></Field>
        <Field label="Available until (optional)" htmlFor="e7"><input id="e7" type="date" value={f.availableUntil ?? ''} onChange={(e) => setF({ ...f, availableUntil: e.target.value || null })} /></Field>
      </div>
      <fieldset><legend>Service villages</legend><div className="chips">{VILLAGES.map((v) => <button type="button" key={v.id} className="chip" aria-pressed={f.serviceVillages.includes(v.name)} onClick={() => toggleV(v.name)}>{v.name}</button>)}</div></fieldset>
      <Field label="Description" htmlFor="e8"><textarea id="e8" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={400} /></Field>
      <label className="row" style={{ marginBottom: 14 }}><input type="checkbox" checked={f.availabilityStatus === 'available'} onChange={(e) => setF({ ...f, availabilityStatus: e.target.checked ? 'available' : 'unavailable' })} style={{ width: 22, height: 22 }} /> Available for bookings</label>
      <div className="row"><button className="btn" disabled={busy}>{busy ? <Busy label="Saving…" /> : 'Save'}</button><button type="button" className="btn secondary" onClick={onDone}>Cancel</button></div>
    </form>
  )
}
