import { useEffect, useRef, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Circle, Clock, Loader2, XCircle, Zap, Flame, Gauge, Handshake, CalendarCheck, Wrench, Search } from 'lucide-react'
import type { RequestStatus, Urgency } from '../../types/request'
import { STATUS_LABEL } from '../../data/machineryCategories'

const STATUS_ICON: Record<RequestStatus, ReactNode> = {
  open: <Circle size={13} />, reviewing: <Search size={13} />, quoted: <Handshake size={13} />, accepted: <CheckCircle2 size={13} />,
  scheduled: <CalendarCheck size={13} />, in_progress: <Wrench size={13} />, completed: <CheckCircle2 size={13} />, cancelled: <XCircle size={13} />,
}
/** Status is always icon + text (never colour alone). */
export const StatusBadge = ({ status }: { status: RequestStatus }) => (
  <span className={`badge s-${status}`}>{STATUS_ICON[status]}{STATUS_LABEL[status]}</span>
)
export const UrgencyBadge = ({ urgency }: { urgency: Urgency }) => (
  <span className={`badge u-${urgency}`}>
    {urgency === 'emergency' ? <Flame size={13} /> : urgency === 'high' ? <Zap size={13} /> : <Gauge size={13} />}
    {urgency === 'emergency' ? 'EMERGENCY' : urgency === 'high' ? 'Urgent' : 'Normal'}
  </span>
)
export const DemoTag = () => <span className="badge demo" title="Sample record – not a real farmer, provider or measurement">Sample</span>

export const Loading = ({ label = 'Loading…' }: { label?: string }) => (
  <div role="status" aria-live="polite"><div className="spinner" /><p className="muted" style={{ textAlign: 'center' }}>{label}</p></div>
)
export const ErrorBox = ({ message, title = 'Something went wrong' }: { message: string; title?: string }) => (
  <div className="alert error" role="alert"><strong><AlertTriangle size={16} style={{ verticalAlign: '-3px' }} /> {title}.</strong> {message}</div>
)
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="empty"><h3 style={{ color: 'var(--ink)' }}>{title}</h3>{children && <p>{children}</p>}{action}</div>
)
export const Stat = ({ n, label, tone }: { n: ReactNode; label: string; tone?: 'rust' }) => (
  <div className={`stat ${tone ?? ''}`}><div className="n">{n}</div><div className="l">{label}</div></div>
)
export const Alert = ({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) => (
  <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>
)
export const Busy = ({ label }: { label: string }) => <><Loader2 size={16} className="spin" /> {label}</>

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="row between" style={{ marginBottom: 20, alignItems: 'flex-end' }}>
      <div><h1 style={{ fontSize: 'clamp(1.7rem,4vw,2.4rem)', marginBottom: 4 }}>{title}</h1>{subtitle && <p className="muted" style={{ margin: 0 }}>{subtitle}</p>}</div>
      {actions && <div className="row">{actions}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}>{t.label}</button>)}
    </div>
  )
}

/** Native <dialog> based confirmation (focus trapped by the browser, Esc closes). */
export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', danger, onConfirm, onCancel }: { open: boolean; title: string; children?: ReactNode; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onCancel() }} aria-labelledby="dlg-title">
      <h3 id="dlg-title">{title}</h3>
      <div>{children}</div>
      <div className="row" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
        <button className="btn secondary" onClick={onCancel}>Cancel</button>
        <button className={`btn ${danger ? 'danger' : ''}`} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  )
}

export const Field = ({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string }) => (
  <div className="field">
    <label htmlFor={htmlFor}>{label}</label>
    {children}
    {hint && !error && <span className="hint">{hint}</span>}
    {error && <span className="err" role="alert">{error}</span>}
  </div>
)

export const Clock_ = Clock
