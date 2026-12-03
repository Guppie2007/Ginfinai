import { EMAIL_ADDRESS, PHONE_DISPLAY, SITE_URL, WHATSAPP_URL } from '../components/site'
import Head from 'next/head'
import Image from 'next/image'
import { FormEvent, useEffect, useRef, useState } from 'react'
import type { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import { Trans, useTranslation } from 'next-i18next'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import i18nConfig from '../lib/i18nConfig'
import LogoMark, { D as MARK_PATH, NODES as MARK_NODES } from '../components/LogoMark'
import Services from '../components/Services'
import ContactForm, { ContactPrefill } from '../components/ContactForm'
import BernChat, { BernHandle, BernPrefill } from '../components/BernChat'
import { BUDGET_INDEX, SUBJECT_INDEX } from '../lib/intake'
import SectionLabel from '../components/SectionLabel'
import ProgressRail from '../components/ProgressRail'
import { asArray } from '../components/asArray'

export const getStaticProps: GetStaticProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale || 'nl', ['common', 'home'], i18nConfig)),
  },
})

type WorkItem = {
  tag: string
  title: string
  desc: string
  result: string
  image?: string
  /** 'phone' toont een staande schermafbeelding in een gsm, anders een browservenster */
  frame?: 'phone' | 'browser'
  imageAlt?: string
  link?: string
  linkLabel?: string
  draft?: boolean
  metric?: string
  tags?: string[]
}
type Job = { text: string; tags?: string[] }

/** Eenmalige onthulling bij het in beeld komen; zonder JS of bij reduced motion meteen de eindtoestand */
function useReveal<T extends Element>(threshold = 0.35) {
  const ref = useRef<T>(null)
  const [state, setState] = useState<'idle' | 'armed' | 'shown'>('idle')
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const el = ref.current
    if (!el) return
    setState('armed')
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState('shown')
          io.disconnect()
        }
      },
      { threshold }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return [ref, state] as const
}

// Tekst die nog tussen vierkante haken staat is een plaatshouder en wordt niet getoond
const isPlaceholder = (s?: string) => !s || /^\[.*\]$/.test(s.trim())

/** Beeldvlak van een werkkaart: screenshot in een browservenster voor een decoratieve knooppuntlijn */
function WorkMedia({ image, title, frame }: { image: string; title: string; frame?: 'phone' | 'browser' }) {
  if (frame === 'phone') {
    return (
      <div className="absolute inset-0 bg-brand-100">
        <svg aria-hidden="true" viewBox="0 0 160 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path
            d="M-10 80 C 30 82, 50 40, 95 44 S 150 18, 172 24"
            fill="none"
            stroke="#C9C0FF"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* Gsm: donkere rand, afgeronde hoeken, bovenkant van het scherm zichtbaar */}
        <div className="absolute bottom-[-12%] left-1/2 top-[8%] aspect-[5/8] -translate-x-1/2 overflow-hidden rounded-[26px] border-[6px] border-ink bg-ink shadow-[0_12px_32px_rgba(19,14,40,0.18)]">
          <Image src={image} alt={title} fill sizes="280px" className="object-cover object-top" />
        </div>
      </div>
    )
  }
  return (
    <div className="absolute inset-0 bg-brand-100">
      <svg aria-hidden="true" viewBox="0 0 160 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path
          d="M-10 80 C 30 82, 50 40, 95 44 S 150 18, 172 24"
          fill="none"
          stroke="#C9C0FF"
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx="140" cy="27" r="3.5" fill="#EEEBFC" stroke="#8B7BFF" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-[9%_8%] flex flex-col overflow-hidden rounded-xl border border-[#D9D3F5] bg-white shadow-[0_8px_24px_rgba(19,14,40,0.08)]">
        <div aria-hidden="true" className="flex flex-none items-center gap-1.5 border-b border-[#D9D3F5] px-3 py-2">
          <span className="h-2 w-2 rounded-full bg-[#D9D3F5]" />
          <span className="h-2 w-2 rounded-full bg-[#D9D3F5]" />
          <span className="h-2 w-2 rounded-full bg-[#D9D3F5]" />
        </div>
        <div className="relative flex-grow">
          <Image src={image} alt={title} fill sizes="(min-width: 901px) 560px, 100vw" className="object-cover" />
        </div>
      </div>
    </div>
  )
}

/** Rustig vlak met het GinfinAI-teken, voor werkkaarten zonder afbeelding */
function WorkPlaceholder() {
  return (
    <div aria-hidden="true" className="flex h-full w-full items-center justify-center bg-selected">
      <svg viewBox="12 52 228 136" className="w-24 opacity-30">
        <path d={MARK_PATH} fill="none" stroke="#5B4BD6" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
        {MARK_NODES.filter((n) => !n.core).map((n, i) => (
          <circle key={i} cx={n.x} cy={n.y} r={n.r} fill="#EEEBFC" stroke="#5B4BD6" strokeWidth="7" />
        ))}
      </svg>
    </div>
  )
}
type Step = { title: string; text: string }

const OG_LOCALE: Record<string, string> = { nl: 'nl_BE', en: 'en_GB', fr: 'fr_BE' }

export default function Home() {
  const { t } = useTranslation('home')
  const { locale = 'nl', defaultLocale = 'nl', locales = ['nl'] } = useRouter()
  const [selected, setSelected] = useState('w0')
  const [open, setOpen] = useState<string | null>('w0')
  const [subject, setSubject] = useState(0)
  const [prefill, setPrefill] = useState<ContactPrefill | undefined>(undefined)
  const [heroQuestion, setHeroQuestion] = useState('')
  const bern = useRef<BernHandle>(null)
  const railWrap = useRef<HTMLDivElement>(null)

  // Bern vult het formulier in (prefill_contact_form): ids van de Worker omzetten naar de keuzes van het formulier
  const fillFromBern = (p: BernPrefill) =>
    setPrefill({
      id: Date.now(),
      message: p.message,
      subject: p.subject ? SUBJECT_INDEX[p.subject] : undefined,
      budget: p.budget ? BUDGET_INDEX[p.budget] : undefined,
    })

  const facts = asArray<string>(t('facts', { returnObjects: true }))
  const work = asArray<WorkItem>(t('work.items', { returnObjects: true })).filter((w) => !w.draft)
  const soloWork = work.length === 1
  const steps = asArray<Step>(t('approach.steps', { returnObjects: true }))
  const pageUrl = (l: string) => SITE_URL + (l === defaultLocale ? '/' : `/${l}`)
  const url = pageUrl(locale)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': `${SITE_URL}/#bedrijf`,
    name: 'GinfinAI',
    url: SITE_URL,
    image: `${SITE_URL}/brand/og-image.png`,
    description: t('meta.description'),
    email: EMAIL_ADDRESS,
    telephone: '+32498420178',
    address: { '@type': 'PostalAddress', streetAddress: 'Notestraat 64', postalCode: '1742', addressLocality: 'Ternat', addressCountry: 'BE' },
    founder: { '@type': 'Person', name: 'Gerben Ceuppens' },
    areaServed: 'BE',
  }

  const [stepsRef, stepsState] = useReveal<HTMLDivElement>()
  const jobs = asArray<Job>(t('about.jobs', { returnObjects: true }))

  // Links als /#dienst-w1 (footer): die dienst selecteren en naar Diensten scrollen.
  // Op gsm naar de rij zelf, want daar opent het paneel onder de rij.
  const router = useRouter()
  useEffect(() => {
    const apply = () => {
      const m = window.location.hash.match(/^#dienst-([wa]\d)$/)
      if (!m) return
      const id = m[1]
      setSelected(id)
      setOpen(id)
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#diensten`)
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.setTimeout(() => {
        const target = window.matchMedia('(min-width: 901px)').matches
          ? document.getElementById('diensten')
          : document.querySelector(`[data-service="${id}"]`)
        target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
      }, 50)
    }
    apply()
    window.addEventListener('hashchange', apply)
    router.events.on('hashChangeComplete', apply)
    return () => {
      window.removeEventListener('hashchange', apply)
      router.events.off('hashChangeComplete', apply)
    }
  }, [router.events])

  // Vraag uit de hero: opent de chat met die vraag als eerste bericht
  const askBern = (e: FormEvent) => {
    e.preventDefault()
    const q = heroQuestion.trim()
    bern.current?.open(q || undefined)
    setHeroQuestion('')
  }

  const select = (id: string) => {
    setSelected(id)
    setOpen((o) => (o === id ? null : id))
  }

  return (
    <>
      <Head>
        <title>{t('meta.title')}</title>
        <meta name="description" content={t('meta.description')} />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta property="og:title" content={t('meta.title')} />
        <meta property="og:description" content={t('meta.description')} />
        <meta property="og:image" content={`${SITE_URL}/brand/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:locale" content={OG_LOCALE[locale] || 'nl_BE'} />
        <meta name="twitter:card" content="summary_large_image" />
        {locales.map((l) => (
          <link key={l} rel="alternate" hrefLang={l} href={pageUrl(l)} />
        ))}
        <link rel="alternate" hrefLang="x-default" href={pageUrl(defaultLocale)} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </Head>

      {/* Hero */}
      <section id="top" className="dotgrid bg-ink text-white">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-12 px-6 pb-14 pt-[72px]">
          <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-6">
            <div className="eyebrow text-ondark-2">{t('hero.eyebrow')}</div>
            <h1 className="m-0 text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.05] tracking-[-0.025em]">
              {t('hero.title1')}
              <br />
              <span className="text-brand-accent">
                {t('hero.title2')}
                <br />
                {/* Laatste woord en punt blijven samen op één regel */}
                {(() => {
                  const words = t('hero.title3').replace(/\.$/, '').split(' ')
                  const last = words.pop()
                  return (
                    <>
                      {words.length > 0 && `${words.join(' ')} `}
                      <span className="whitespace-nowrap">
                        {last}
                        {/* Visueel het amber punt; voor schermlezers blijft het een gewone punt.
                            Maat gemeten aan de punt van Onest semibold: Ø 0,15em, 0,05em ruimte na de letter. */}
                        <span className="sr-only">.</span>
                        <span aria-hidden="true" className="ml-[0.05em] inline-block h-[0.15em] w-[0.15em] translate-y-[0.01em] rounded-full bg-accent align-baseline" />
                      </span>
                    </>
                  )
                })()}
              </span>
            </h1>
            <p className="m-0 max-w-[560px] text-[19px] leading-relaxed text-ondark">{t('hero.lead')}</p>
            <div className="flex flex-wrap gap-3 pt-1 min-[360px]:max-[900px]:flex-nowrap">
              <a href="#contact" className="btn-primary whitespace-nowrap max-[900px]:min-h-12 max-[900px]:px-5">
                {t('hero.ctaMessage')}
              </a>
              <a href={WHATSAPP_URL} className="btn-ghost-dark whitespace-nowrap max-[900px]:min-h-12 max-[900px]:px-5">
                {t('hero.ctaWhatsapp')}
              </a>
            </div>
            {/* Vraag Bern: compact (48 px), met zichtbaar label voor schermlezers; de placeholder is enkel een voorbeeld */}
            <form onSubmit={askBern} className="w-full max-w-[460px] self-start">
              <label htmlFor="hero-bern" className="sr-only">
                {t('hero.askBernLabel')}
              </label>
              <div className="flex h-12 items-center gap-2 rounded-full border border-ink-border bg-ink-3 pl-2 pr-0.5 focus-within:border-brand-light focus-within:ring-2 focus-within:ring-brand-ondark/50">
                <Image src="/brand/bern-avatar.png" alt="" width={32} height={32} className="h-8 w-8 flex-none" />
                <input
                  id="hero-bern"
                  type="text"
                  maxLength={600}
                  autoComplete="off"
                  enterKeyHint="send"
                  value={heroQuestion}
                  onChange={(e) => setHeroQuestion(e.target.value)}
                  placeholder={t('hero.askBernPlaceholder')}
                  className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-white outline-none placeholder:text-ondark-3 focus-visible:outline-none"
                />
                <button
                  type="submit"
                  aria-label={t('hero.askBernSend')}
                  className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-brand text-white hover:bg-brand-deep"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
          <div className="flex min-w-0 flex-[1_1_420px] justify-center">
            <LogoMark
              onPick={(g) => {
                const id = g === 'web' ? 'w0' : 'a0'
                setSelected(id)
                setOpen(id)
              }}
            />
          </div>
        </div>
        <div className="border-t border-ink-line">
          <ul className="m-0 mx-auto flex max-w-page list-none flex-wrap gap-x-10 gap-y-3 px-6 py-5 text-sm text-ondark-2">
            {facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      </section>

      <div ref={railWrap} id="inhoud" className="relative">
        {/* 01 Diensten */}
        <section className="rp mx-auto flex max-w-page flex-col gap-10 px-6 pb-[72px] pt-24 nav:gap-7">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex max-w-[640px] flex-col gap-2.5">
              <SectionLabel anchor="diensten" className="text-brand">
                {t('services.eyebrow')}
              </SectionLabel>
              <h2 className="h2">{t('services.title')}</h2>
            </div>
            <p className="m-0 max-w-[380px] text-base leading-relaxed text-muted">{t('services.intro')}</p>
          </div>
          <Services selected={selected} open={open} onSelect={select} onAsk={setSubject} />
        </section>

        {/* 02 Werk: verborgen zolang er geen publiceerbaar project is */}
        {work.length > 0 && (
          <section className="bg-lavender">
            <div className="rp mx-auto flex max-w-page flex-col gap-10 px-6 py-24">
              <div className="flex max-w-[640px] flex-col gap-2.5">
                <SectionLabel anchor="werk" className="text-brand">
                  {t('work.eyebrow')}
                </SectionLabel>
                <h2 className="h2">{t('work.title')}</h2>
              </div>
              <div className="flex flex-wrap gap-6">
                {work.map((w) => (
                  <article
                    key={w.title}
                    className={
                      'flex min-w-0 flex-col gap-5 rounded-[20px] border border-line bg-white p-5 ' +
                      (soloWork ? 'w-full nav:flex-row nav:items-center nav:gap-8' : 'flex-[1_1_480px]')
                    }
                  >
                    <div className={'relative aspect-[16/10] overflow-hidden rounded-2xl ' + (soloWork ? 'w-full nav:w-1/2 nav:flex-none' : 'w-full')}>
                      {w.image ? (
                        <WorkMedia image={w.image} title={w.imageAlt || w.title} frame={w.frame} />
                      ) : (
                        <div className="absolute inset-0 bg-brand-100">
                          <WorkPlaceholder />
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-3 px-1 pb-1">
                      {asArray<string>(w.tags).length > 0 ? (
                        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                          {asArray<string>(w.tags).map((tag) => (
                            <li key={tag} className="rounded-full border border-line px-3 py-1 text-[13px] leading-snug text-muted">
                              {tag}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-[13px] font-semibold uppercase text-brand">{w.tag}</div>
                      )}
                      <h3 className="m-0 text-2xl font-semibold">{w.title}</h3>
                      <p className="m-0 text-base leading-relaxed text-muted">{w.desc}</p>
                      {!isPlaceholder(w.metric) ? (
                        <p className="m-0 mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="whitespace-nowrap text-[40px] font-semibold leading-tight text-ink underline decoration-accent decoration-[6px] underline-offset-[6px]">
                            {w.metric}
                          </span>
                          {!isPlaceholder(w.result) && <span className="text-base text-muted">{w.result}</span>}
                        </p>
                      ) : (
                        !isPlaceholder(w.result) && <p className="m-0 mt-1 text-lg font-semibold text-brand">{w.result}</p>
                      )}
                      {w.link && (
                        <a
                          href={w.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex min-h-[44px] items-center gap-2 self-start font-medium text-brand hover:text-brand-deep"
                        >
                          {w.linkLabel}
                          <span aria-hidden="true">↗</span>
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 03 Aanpak */}
        <section className="rp mx-auto flex max-w-page flex-col gap-10 px-6 py-24">
          <div className="flex max-w-[640px] flex-col gap-2.5">
            <SectionLabel anchor="aanpak" className="text-brand">
              {t('approach.eyebrow')}
            </SectionLabel>
            <h2 className="h2">{t('approach.title')}</h2>
          </div>
          {/* Bij het in beeld komen bouwt de lijn zich op van links naar rechts (op gsm van boven naar onder)
              en verschijnen de knooppunten één voor één, telkens als de lijn ze bereikt. */}
          <div ref={stepsRef} className="relative">
            <div
              aria-hidden="true"
              className={
                'absolute left-4 top-[13px] hidden h-1.5 origin-left rounded-[3px] bg-brand nav:block ' +
                (stepsState === 'shown' ? 'transition-transform duration-[900ms] ease-linear ' : '') +
                (stepsState === 'armed' ? 'scale-x-0' : 'scale-x-100')
              }
              style={{ right: 'calc((100% - 64px) / 3 - 16px)' }}
            />
            <ol className="relative m-0 grid list-none grid-cols-1 gap-8 p-0 nav:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
              {steps.map((s, i) => {
                const last = i === steps.length - 1
                const armed = stepsState === 'armed'
                const shown = stepsState === 'shown'
                return (
                  <li key={s.title} className="relative flex flex-col gap-3.5 pl-[52px] nav:pl-0">
                    {/* Op gsm loopt de lijn verticaal door naar het volgende knooppunt */}
                    {!last && (
                      <span
                        aria-hidden="true"
                        className={
                          'absolute -bottom-12 left-[13px] top-4 w-1.5 origin-top rounded-[3px] bg-brand-500 nav:hidden ' +
                          (shown ? 'transition-transform duration-[450ms] ease-linear ' : '') +
                          (armed ? 'scale-y-0' : 'scale-y-100')
                        }
                        style={shown ? { transitionDelay: `${i * 450}ms` } : undefined}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={
                        'absolute left-0 top-0 z-[1] box-border h-8 w-8 rounded-full border-[7px] nav:static ' +
                        (last ? 'border-brand-deep bg-brand-light ' : 'border-brand bg-white ') +
                        (shown ? 'transition-[opacity,transform] duration-300 ease-out ' : '') +
                        (armed ? 'scale-50 opacity-0' : 'scale-100 opacity-100')
                      }
                      style={shown ? { transitionDelay: `${i * 450}ms` } : undefined}
                    />
                    <span className="eyebrow flex min-h-8 items-center text-brand nav:min-h-0">{t('approach.step', { n: i + 1 })}</span>
                    <h3 className="m-0 text-[22px] font-semibold">{s.title}</h3>
                    <p className="m-0 max-w-[340px] text-base leading-relaxed text-muted">{s.text}</p>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>

        {/* 04 Over mij */}
        <section className="bg-ink text-white">
          <div className="rp relative mx-auto flex max-w-page flex-wrap items-start gap-14 px-6 py-24">
            {/* Anker op de bovenkant van de inhoud (foto), niet op het label: py-24 = 96px bovenpadding */}
            <span id="over" aria-hidden="true" className="anchor pointer-events-none absolute left-0 top-24 h-0 w-0" />
            <Image
              src="/images/me_2025.jpg"
              alt={t('about.photoAlt')}
              width={380}
              height={475}
              className="aspect-[4/5] w-[380px] min-w-0 max-w-full flex-[0_1_380px] rounded-3xl object-cover"
            />
            <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-5">
              <SectionLabel className="text-brand-accent">
                {t('about.eyebrow')}
              </SectionLabel>
              <h2 className="h2">{t('about.title')}</h2>
              <p className="m-0 max-w-[640px] text-lg leading-[1.65] text-ondark">{t('about.p1')}</p>
              <p className="m-0 text-lg leading-[1.65] text-ondark">{t('about.p2')}</p>
              {jobs.length > 0 && (
                <div className="flex max-w-[640px] flex-col gap-3 pt-1">
                  <h3 className="m-0 text-base font-semibold text-white">{t('about.jobsTitle')}</h3>
                  <ul className="relative m-0 flex list-none flex-col gap-4 p-0">
                    <span aria-hidden="true" className="absolute bottom-3 left-[6px] top-3 w-0.5 bg-ink-line" />
                    {jobs.map((j) => (
                      <li key={j.text} className="relative flex flex-col gap-2 pl-8">
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-[0.35em] box-border h-[14px] w-[14px] rounded-full border-[3px] border-brand-accent bg-ink"
                        />
                        <span className="text-base leading-relaxed text-ondark">{j.text}</span>
                        {asArray<string>(j.tags).length > 0 && (
                          <span className="flex flex-wrap gap-1.5">
                            {asArray<string>(j.tags).map((tag) => (
                              <span key={tag} className="rounded-full border border-ink-line px-2.5 py-0.5 text-[12px] leading-snug text-ondark-2">
                                {tag}
                              </span>
                            ))}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex max-w-[560px] items-center gap-3.5 rounded-2xl bg-ink-3 px-[18px] py-4">
                <Image src="/brand/bern-avatar.png" alt="" width={48} height={48} unoptimized className="h-12 w-12 flex-shrink-0" />
                <p className="m-0 text-[15px] leading-normal text-ondark">
                  <Trans t={t} i18nKey="about.bern" components={{ em: <em /> }} />
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 05 Contact */}
        <section className="rp mx-auto flex max-w-page flex-wrap gap-12 px-6 py-24">
          <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-5 nav:gap-4">
            <SectionLabel anchor="contact" className="text-brand">
              {t('contact.eyebrow')}
            </SectionLabel>
            <h2 className="h2">{t('contact.title')}</h2>
            <p className="m-0 text-[17px] leading-relaxed text-muted">{t('contact.intro')}</p>
            <div className="flex flex-col border-t border-line">
              <a href={`mailto:${EMAIL_ADDRESS}`} className="flex flex-col gap-1 border-b border-line py-4 text-ink no-underline hover:text-brand">
                <span className="text-[13px] text-muted">{t('contact.emailLabel')}</span>
                <span className="text-[17px]">{EMAIL_ADDRESS}</span>
              </a>
              <a href={WHATSAPP_URL} className="flex flex-col gap-1 border-b border-line py-4 text-ink no-underline hover:text-brand">
                <span className="text-[13px] text-muted">{t('contact.phoneLabel')}</span>
                <span className="text-[17px]">{PHONE_DISPLAY}</span>
              </a>
              <div className="flex flex-col gap-1 border-b border-line py-4">
                <span className="text-[13px] text-muted">{t('contact.regionLabel')}</span>
                <span className="text-[17px]">{t('contact.region')}</span>
              </div>
            </div>
          </div>
          <div className="relative min-w-0 flex-[1_1_560px] rounded-3xl bg-lavender p-8 nav:p-6 max-[480px]:p-5">
            <ContactForm subject={subject} onSubject={setSubject} prefill={prefill} />
          </div>
        </section>

        {/* Het spoor staat achteraan in de DOM: de knop "Chat met Bern" komt zo niet vóór alle inhoud in de tabvolgorde */}
        <ProgressRail wrap={railWrap} onOpenBern={() => bern.current?.open()} />
      </div>

      <BernChat ref={bern} onForward={(q) => setPrefill({ id: Date.now(), message: q })} onPrefill={fillFromBern} />
    </>
  )
}
