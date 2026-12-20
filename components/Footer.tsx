import { EMAIL_ADDRESS, PHONE_DISPLAY, WHATSAPP_URL } from './site'
import Image from 'next/image'
import Link from 'next/link'
import { useTranslation } from 'next-i18next'
import { asArray } from './asArray'

export default function Footer() {
  const { t } = useTranslation('common')
  // Elke dienst linkt naar /#dienst-<id>; de homepage selecteert die dienst en scrolt naar Diensten
  const services = asArray<{ label: string; id: string } | string>(t('footer.servicesList', { returnObjects: true })).map((s) =>
    typeof s === 'string' ? { label: s, id: '' } : s
  )
  const link = 'inline-flex min-h-[44px] items-center self-start text-ondark no-underline hover:text-white'

  return (
    <footer className="bg-ink text-ondark">
      <div className="mx-auto flex max-w-page flex-col gap-10 px-6 pb-8 pt-14">
        <div className="flex flex-wrap justify-between gap-8">
          <div className="flex max-w-[320px] flex-col gap-3.5">
            <Image
              src="/brand/ginfinai-logo-horizontaal-op-donker.svg"
              alt="GinfinAI"
              width={176}
              height={40}
              className="h-10 w-auto self-start"
            />
            <p className="m-0 text-[15px] leading-relaxed text-ondark-2">{t('footer.tagline')}</p>
          </div>
          <div className="flex flex-wrap gap-12 text-[15px]">
            <div className="flex flex-col">
              <span className="pb-1 text-[13px] text-ondark-3">{t('footer.services')}</span>
              {services.map((s) => (
                <Link key={s.label} href={s.id ? `/#dienst-${s.id}` : '/#diensten'} scroll={false} className={link}>
                  {s.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-col">
              <span className="pb-1 text-[13px] text-ondark-3">{t('footer.contact')}</span>
              <a href={`mailto:${EMAIL_ADDRESS}`} className={link}>
                {EMAIL_ADDRESS}
              </a>
              <a href={WHATSAPP_URL} className={link}>
                {PHONE_DISPLAY}
              </a>
              <span className="py-2.5">{t('footer.address')}</span>
            </div>
          </div>
        </div>
        <div className="border-t border-ink-line pt-3 text-[13px] text-ondark-3">
          {/* Op gsm smaller dan wat de Bern-knop (52px + 16px marge + 16px) vrijlaat; privacy en voorwaarden eronder */}
          <div className="flex max-w-[calc(100%-84px)] flex-col gap-x-6 nav:max-w-none nav:flex-row nav:flex-wrap nav:items-center">
            <span className="py-1">{t('footer.legal', { year: new Date().getFullYear() })}</span>
            <span className="flex gap-5">
              <Link href="/privacy" className="inline-flex min-h-[44px] items-center text-ondark-3 hover:text-white">
                {t('footer.privacy')}
              </Link>
              <Link href="/voorwaarden" className="inline-flex min-h-[44px] items-center text-ondark-3 hover:text-white">
                {t('footer.terms')}
              </Link>
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}
