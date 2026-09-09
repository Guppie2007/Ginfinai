'use client'
import Head from 'next/head'
import type { NextPage } from 'next'
import { motion } from 'framer-motion'
import ParticlesBackground from '../components/ParticlesBackground'
import InfinityOrbit from '../components/InfinityOrbit'
import { GetStaticProps } from 'next'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import { useTranslation } from 'next-i18next'

export const getStaticProps: GetStaticProps = async ({ locale }) => {
  return {
    props: {
      ...(await serverSideTranslations(locale || 'nl', ['common', 'home', 'ai', 'header', 'footer'])),
    },
  }
}

const Ai: NextPage = () => {
  const { t } = useTranslation(['ai', 'home'])

  const services = [
    { key: 'chatbots' },
    { key: 'automation' },
    { key: 'dashboards' },
    { key: 'rag' },
  ]

  const processSteps = ['intake', 'proposal', 'build', 'delivery', 'optimize']

  return (
    <>
      <Head>
        <title>{String(t('meta.title', 'GinfinAI - AI Solutions'))}</title>
        <meta name="description" content={String(t('meta.description', 'AI solutions by GinfinAI'))} />
      </Head>

      <div className="pt-24">
        {/* Hero Section */}
        <section className="relative py-12 bg-gray-900">
          <ParticlesBackground />
          <InfinityOrbit />

          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <motion.h2
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-3xl md:text-4xl font-bold text-white mb-6 neon-text"
            >
              {String(t('title', 'AI Solutions'))}
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-gray-300 text-lg md:text-xl max-w-3xl mx-auto"
            >
              {String(t('subtitle', 'AI solutions tailored to your needs.'))}
            </motion.p>
          </div>

          {/* Services Grid */}
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
            <motion.h3
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-2xl font-semibold text-white text-center mb-3 neon-text"
            >
              {String(t('services.title', 'What can I build for you?'))}
            </motion.h3>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-gray-300 text-center max-w-2xl mx-auto mb-10"
            >
              {String(t('services.subtitle', ''))}
            </motion.p>
          </div>

          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 grid md:grid-cols-2 gap-8">
            {services.map((service, idx) => (
              <motion.div
                key={service.key}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: idx * 0.1 }}
                className="p-8 bg-gray-800/50 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-500/30 hover:border-purple-400/50 transition"
              >
                <h3 className="text-xl font-semibold text-white text-center mb-4 neon-text">
                  {String(t(`services.${service.key}.title`, ''))}
                </h3>
                <p className="text-gray-300 text-center">
                  {String(t(`services.${service.key}.description`, ''))}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Expertise / Coming soon Section */}
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
            <motion.h3
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-2xl font-semibold text-white mb-4 neon-text"
            >
              {String(t('expertise.title', 'Coming soon'))}
            </motion.h3>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-gray-300 text-lg"
            >
              {String(t('expertise.text', ''))}
            </motion.p>
          </div>

          {/* Process Section */}
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <motion.h3
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-2xl font-semibold text-white text-center mb-10 neon-text"
            >
              {String(t('home:process.title', 'How do we work together?'))}
            </motion.h3>
            <div className="grid sm:grid-cols-2 md:grid-cols-5 gap-6">
              {processSteps.map((step, idx) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: idx * 0.1 }}
                  className="text-center"
                >
                  <div className="w-10 h-10 mx-auto mb-3 flex items-center justify-center rounded-full border-2 border-purple-500 text-purple-300 font-bold neon-text">
                    {idx + 1}
                  </div>
                  <h4 className="text-white font-semibold mb-2">
                    {String(t(`home:process.steps.${step}.title`, ''))}
                  </h4>
                  <p className="text-gray-400 text-sm">
                    {String(t(`home:process.steps.${step}.description`, ''))}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Capacity note */}
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pb-4 text-center">
            <motion.p
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-gray-400 text-sm"
            >
              {String(t('capacity_note', ''))}
            </motion.p>
          </div>

          {/* Additional CTA Section */}
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
            <motion.h3
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-2xl font-semibold text-white mb-4 neon-text"
            >
              {String(t('questions_title', 'Questions?'))}
            </motion.h3>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-gray-300 text-lg mb-6 max-w-2xl mx-auto"
            >
              {String(t('questions_text', 'Reach out if you have any questions about AI solutions.'))}
            </motion.p>
            <motion.a
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.4 }}
              href="mailto:info@ginfinai.be?subject=Vraag over AI oplossingen"
              className="inline-block px-8 py-3 bg-purple-600 text-white font-bold rounded-lg shadow-md hover:shadow-purple-500/50 transition transform hover:-translate-y-1 neon-button-cta"
            >
              {String(t('contact_button', 'Contact Us'))}
            </motion.a>
          </div>
        </section>
      </div>

      {/* Global styles */}
      <style jsx global>{`
        .neon-text {
          text-shadow: 0 0 6px rgba(168, 85, 247, 0.8);
        }

        .neon-button-cta {
          box-shadow: 0 0 12px rgba(168, 85, 247, 0.7);
          border: 2px solid rgba(168, 85, 247, 0.5);
          font-weight: 600;
          letter-spacing: 0.5px;
          position: relative;
          overflow: hidden;
        }

        @media (min-width: 768px) {
          .neon-text {
            text-shadow: 0 0 8px rgba(168, 85, 247, 0.8);
          }
        }
      `}</style>
    </>
  )
}

export default Ai
