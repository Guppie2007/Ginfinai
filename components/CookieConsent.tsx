'use client'
import { useEffect, useRef, useState, type FC } from 'react'
import Script from 'next/script'
import { useTranslation } from 'next-i18next'

const CONSENT_KEY = 'ginfinai-cookie-consent'
const GA_ID = 'G-2DP92KLE3B'

type Consent = 'accepted' | 'declined' | null

const CookieConsent: FC = () => {
  const { t } = useTranslation('common')
  const [consent, setConsent] = useState<Consent>(null)
  const [ready, setReady] = useState(false)
  const bannerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const stored = window.localStorage.getItem(CONSENT_KEY) as Consent
    setConsent(stored)
    setReady(true)
  }, [])

  // Reserve space at the bottom of the page so the fixed banner never covers content/CTAs.
  useEffect(() => {
    if (!ready || consent !== null) {
      document.body.style.paddingBottom = ''
      return
    }
    const updatePadding = () => {
      if (bannerRef.current) {
        document.body.style.paddingBottom = `${bannerRef.current.offsetHeight}px`
      }
    }
    updatePadding()
    window.addEventListener('resize', updatePadding)
    return () => {
      window.removeEventListener('resize', updatePadding)
      document.body.style.paddingBottom = ''
    }
  }, [ready, consent])

  const choose = (value: Exclude<Consent, null>) => {
    window.localStorage.setItem(CONSENT_KEY, value)
    setConsent(value)
  }

  return (
    <>
      {consent === 'accepted' && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_ID}');`}
          </Script>
        </>
      )}

      {ready && consent === null && (
        <div ref={bannerRef} role="region" aria-label="Cookie consent" className="fixed inset-x-0 bottom-0 z-[999998] p-4 sm:p-6">
          <div className="max-w-3xl mx-auto bg-gray-900/95 backdrop-blur-sm border border-purple-500/40 rounded-xl shadow-lg p-5 flex flex-col sm:flex-row items-center gap-4">
            <p className="text-sm text-gray-300 flex-1">
              {String(
                t(
                  'cookie_consent.text',
                  'Deze site gebruikt cookies voor analytics om de website te verbeteren. Ga je hiermee akkoord?'
                )
              )}{' '}
              <a href="/privacy" className="underline text-purple-300 hover:text-white">
                {String(t('cookie_consent.link', 'Meer info'))}
              </a>
            </p>
            <div className="flex gap-3 shrink-0">
              <button
                onClick={() => choose('declined')}
                className="px-4 py-2 border border-purple-500 text-purple-300 rounded-lg hover:bg-purple-500/10 transition-colors text-sm"
              >
                {String(t('cookie_consent.decline', 'Weigeren'))}
              </button>
              <button
                onClick={() => choose('accepted')}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-colors text-sm font-semibold"
              >
                {String(t('cookie_consent.accept', 'Accepteren'))}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default CookieConsent
