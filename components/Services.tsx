import { useTranslation } from 'next-i18next'
import { asArray } from './asArray'
import ServiceIcon from './ServiceIcon'

export type Service = {
  id: string
  subject: number
  title: string
  lead: string
  /** AI-voorbeelden: in de rij het label "Voorbeeld" in plaats van een doorlooptijd */
  example?: boolean
  desc: string
  points: string[]
}

type Props = {
  selected: string
  open: string | null
  onSelect: (id: string) => void
  onAsk: (subject: number) => void
}

/** Opsomming als knooppunten aan een verticale lijn, voor op het paarse paneel */
function NodeList({ points, className }: { points: string[]; className: string }) {
  return (
    <ul className={'relative m-0 flex list-none flex-col p-0 ' + className}>
      <span aria-hidden="true" className="absolute bottom-2 left-[6px] top-2 w-0.5 bg-brand-200/50" />
      {points.map((p) => (
        <li key={p} className="relative pl-8">
          <span
            aria-hidden="true"
            className="absolute left-0 top-[0.3em] box-border h-[14px] w-[14px] rounded-full border-[3px] border-white bg-brand-500"
          />
          {p}
        </li>
      ))}
    </ul>
  )
}

export default function Services({ selected, open, onSelect, onAsk }: Props) {
  const { t } = useTranslation('home')
  const web = asArray<Service>(t('services.web', { returnObjects: true }))
  const ai = asArray<Service>(t('services.ai', { returnObjects: true }))
  const all = [...web, ...ai]
  const sel = all.find((s) => s.id === selected) || all[0]
  if (!sel) return null
  const groupOf = (id: string) => (id.startsWith('a') ? t('services.aiTitle') : t('services.webTitle'))

  const askButton = (s: Service, big?: boolean) =>
    big ? (
      <a
        href="#contact"
        onClick={() => onAsk(s.subject)}
        className="inline-flex min-h-[48px] items-center gap-3 rounded-full bg-white pl-[22px] pr-2 text-base font-medium text-ink no-underline hover:bg-lavender hover:text-ink"
      >
        {t('services.cta')}
        <span aria-hidden="true" className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white">
          →
        </span>
      </a>
    ) : (
      <a
        href="#contact"
        onClick={() => onAsk(s.subject)}
        className="flex min-h-[48px] items-center justify-center rounded-full bg-white text-[15px] font-medium text-ink no-underline hover:text-ink"
      >
        {t('services.cta')}
      </a>
    )

  const column = (title: string, intro: string, items: Service[], offset: number, accent?: boolean) => (
    <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-1.5">
      <div className="flex items-end justify-between gap-4 px-4 pb-3.5 nav:pb-1">
        <h3 className={'m-0 text-[26px] font-semibold ' + (accent ? 'text-brand' : '')}>{title}</h3>
        <span className="max-w-[260px] text-right text-sm leading-snug text-muted">{intro}</span>
      </div>
      {items.map((s, i) => {
        const on = selected === s.id
        const isOpen = open === s.id
        return (
          <div key={s.id} data-service={s.id} className="anchor flex flex-col">
            <button
              type="button"
              onClick={() => onSelect(s.id)}
              aria-expanded={isOpen}
              className={
                'group flex min-h-[76px] w-full nav:min-h-[56px] cursor-pointer items-center gap-3 border-0 border-b px-4 text-left transition-colors nav:gap-5 ' +
                (on ? 'rounded-[14px] border-transparent bg-selected' : 'border-line bg-transparent hover:bg-lavender')
              }
            >
              <span
                className={
                  'mt-3 w-7 self-start text-sm leading-7 tabular-nums max-[479px]:hidden nav:mt-0 nav:self-center ' +
                  (on ? 'text-brand' : 'text-subtle')
                }
              >
                {String(offset + i + 1).padStart(2, '0')}
              </span>
              <ServiceIcon
                id={s.id}
                open={on ? 'fill-selected' : 'fill-white group-hover:fill-lavender'}
                className="mt-3 h-7 w-7 flex-none self-start text-brand nav:mt-0 nav:self-center"
              />
              <span className="flex min-w-0 flex-grow flex-col gap-0.5 py-3 nav:flex-row nav:items-center nav:gap-5 nav:py-0">
                <span className="text-[clamp(18px,1.8vw,22px)] font-medium leading-7 tracking-[-0.01em] nav:flex-grow">{s.title}</span>
                {/* Doorlooptijd (of het label Voorbeeld) onder de titel op gsm, rechts op desktop */}
                {s.example ? (
                  <span className="self-start whitespace-nowrap rounded-full border border-brand-200 px-2.5 py-0.5 text-[12px] font-medium text-brand nav:self-center">
                    {t('services.example')}
                  </span>
                ) : (
                  <span className="whitespace-nowrap text-[13px] text-muted nav:text-sm">{s.lead}</span>
                )}
              </span>
            </button>
            {/* Op gsm opent het paneel onder de aangetikte rij */}
            {isOpen && (
              <div className="nav:hidden">
                <div className="mb-3 mt-2 flex flex-col gap-3.5 rounded-[20px] bg-brand p-6 text-white">
                  <p className="m-0 text-base leading-normal text-brand-panel">{s.desc}</p>
                  <NodeList points={s.points} className="gap-2 text-[15px]" />
                  <div className="flex flex-col gap-3.5 border-t border-brand-rule pt-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="whitespace-nowrap text-lg font-semibold">{t('services.price')}</span>
                      <span className="text-[13px] text-brand-panel">{t('services.lead', { lead: s.lead })}</span>
                    </div>
                    {askButton(s)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )

  return (
    <>
      <div className="flex flex-wrap gap-x-8 gap-y-6">
        {column(t('services.webTitle'), t('services.webIntro'), web, 0)}
        {column(t('services.aiTitle'), t('services.aiIntro'), ai, web.length, true)}
      </div>

      {/* Desktop: links titel, uitleg en de knop; rechts de punten. Zo blijft het paneel laag genoeg
          om samen met de titel van de sectie in beeld te passen, zonder aangepaste scrollmarge. */}
      <div
        aria-live="polite"
        className="hidden flex-wrap gap-x-14 gap-y-6 rounded-[28px] bg-brand px-12 py-9 text-white nav:flex"
      >
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <div className="eyebrow text-brand-panel">
            {t('services.selected')} · {groupOf(sel.id)}
          </div>
          <h3 className="m-0 text-4xl font-semibold tracking-[-0.02em]">{sel.title}</h3>
          <p className="m-0 max-w-[460px] text-[17px] leading-relaxed text-brand-panel">{sel.desc}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-3">
            {askButton(sel, true)}
            <span className="flex flex-col text-sm leading-snug">
              <span className="font-semibold text-white">{t('services.price')}</span>
              <span className="text-brand-panel">{t('services.lead', { lead: sel.lead })}</span>
            </span>
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col justify-center">
          <NodeList points={sel.points} className="gap-3 text-base" />
        </div>
      </div>
    </>
  )
}
