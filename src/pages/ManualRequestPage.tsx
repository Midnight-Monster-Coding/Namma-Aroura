import { Link } from 'react-router-dom'
import { Mic } from 'lucide-react'
import { PageHeader } from '../components/common'
import { RequestForm } from '../components/forms/RequestForm'
import { useI18n } from '../i18n/I18nProvider'

export default function ManualRequestPage() {
  const { t } = useI18n()
  return (
    <div className="container page" style={{ maxWidth: 860 }}>
      <PageHeader title={t('form.title')} subtitle={t('form.subtitle')} actions={<Link className="btn secondary" to="/voice-request"><Mic size={18} /> {t('form.talk')}</Link>} />
      <RequestForm />
    </div>
  )
}
