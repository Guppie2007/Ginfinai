import React from 'react'
import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { SpeedInsights } from '@vercel/speed-insights/next'
import Header from '../components/Header'
import Footer from '../components/Footer'
import CookieConsent from '../components/CookieConsent'
import { appWithTranslation } from 'next-i18next'
import '../i18n'

function App({ Component, pageProps }: AppProps) {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-grow">
        <Component {...pageProps} />
      </main>
      <Footer />
      <CookieConsent />
      <SpeedInsights />
    </div>
  )
}
export default appWithTranslation(App)