'use client'
import Head from 'next/head'
import type { NextPage } from 'next'
import { motion } from 'framer-motion'
import { GetStaticProps } from 'next'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { useTranslation } from 'next-i18next'

export const getStaticProps: GetStaticProps = async ({ locale }) => {
  return {
    props: {
      ...(await serverSideTranslations(locale || 'nl', ['common', 'legal', 'header', 'footer'])),
    },
  }
}

interface LegalSection {
  heading: string
  body: string
}

const Privacy: NextPage = () => {
  const { t } = useTranslation('legal')
  const sections = t('privacy.sections', { returnObjects: true }) as LegalSection[]

  return (
    <>
      <Head>
        <title>{String(t('privacy.meta_title', 'Privacybeleid | GinfinAI'))}</title>
        <meta name="description" content={String(t('privacy.meta_description', ''))} />
      </Head>

      <div className="pt-32 pb-24 bg-gray-900 min-h-screen">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-3xl md:text-4xl font-bold text-white mb-2 neon-text"
          >
            {String(t('privacy.title', 'Privacybeleid'))}
          </motion.h1>
          <p className="text-sm text-gray-500 mb-8">{String(t('privacy.lastUpdated', ''))}</p>
          <p className="text-gray-300 leading-relaxed mb-10">{String(t('privacy.intro', ''))}</p>

          <div className="space-y-8">
            {Array.isArray(sections) &&
              sections.map((section, idx) => (
                <div key={idx}>
                  <h2 className="text-xl font-semibold text-white mb-2">{section.heading}</h2>
                  <p className="text-gray-300 leading-relaxed">{section.body}</p>
                </div>
              ))}
          </div>
        </div>
      </div>
    </>
  )
}

export default Privacy
