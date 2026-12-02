import { t } from '../i18n'
import { Modal } from './ui'
import { SCHOOL } from '../school'

/** The school's WhatsApp, for help with accounts. */
export const SCHOOL_WHATSAPP = (import.meta.env.VITE_SCHOOL_WHATSAPP as string | undefined) ?? SCHOOL.whatsapp
export const schoolWhatsAppLink = () => `https://wa.me/${SCHOOL_WHATSAPP.replace(/\D/g, '')}`

export function PrivacyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title={t('privacy.title')} onClose={onClose} readOnly
      footer={<button type="button" className="btn-primary w-full" onClick={onClose}>{t('common.close')}</button>}>
      <p className="leading-relaxed text-ink-soft">{t('privacy.body')}</p>
    </Modal>
  )
}
