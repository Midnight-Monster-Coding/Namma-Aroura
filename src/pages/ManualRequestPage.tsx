import { Link } from 'react-router-dom'
import { Mic } from 'lucide-react'
import { PageHeader } from '../components/common'
import { RequestForm } from '../components/forms/RequestForm'

export default function ManualRequestPage() {
  return (
    <div className="container page" style={{ maxWidth: 860 }}>
      <PageHeader title="Request agricultural machinery" subtitle="Fill the form. Prefer to speak? Use the voice call instead." actions={<Link className="btn secondary" to="/voice-request"><Mic size={18} /> Talk instead</Link>} />
      <RequestForm />
    </div>
  )
}
