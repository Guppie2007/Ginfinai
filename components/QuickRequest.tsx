import { useId, useState } from 'react'
import { useTranslation } from 'next-i18next'
import { asArray } from './asArray'
import {
  buildSummary,
  emptyAnswers,
  hasAnswers,
  INTAKE_STEPS,
  IntakeAnswers,
  IntakeCopy,
  NEED_SERVICE,
  toggleAnswer,
} from '../lib/intake'

type Service = { id: string; subject: number; lead: string }

export type QuickRequestResult = { subject?: number; summary: string }

/**
 * Optionele, inklapbare stap bovenaan het contactformulier ("Snelle aanvraag", SPEC §13).
 * Toont geen bedrag: wel de doorlooptijd van de dienst en de belofte van een vrijblijvende
 * prijsindicatie binnen één werkdag. De bezoeker verstuurt zelf; hier wordt enkel het onderwerp
 * gekozen en een nette samenvatting aan het bericht toegevoegd.
 */
export default function QuickRequest({ onApply }: { onApply: (r: QuickRequestResult) => void }) {
  const { t } = useTranslation('home')
  const uid = useId()
  const panelId = `${uid}-paneel`
  const [open, setOpen] = useState(false)
  const [answers, setAnswers] = useState<IntakeAnswers>(emptyAnswers)

  const services = [...asArray<Service>(t('services.web', { returnObjects: true })), ...asArray<Service>(t('services.ai', { returnObjects: true }))]
  const need = answers.need[0]
  const service = need ? services.find((s) => s.id === NEED_SERVICE[need]) : undefined

  const copy: IntakeCopy = {
    title: t('contact.intake.title'),
    // In het bericht leest "Wat hebt u nodig: Nieuwe website" beter dan met vraagteken
    stepLabel: (id) => t(`contact.intake.${id}.legend`).replace(/\s*\?\s*$/, ''),
    optionLabel: (id, o) => t(`contact.intake.${id}.options.${o}`),
  }
  const answered = hasAnswers(answers)

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-field bg-white px-4 text-left text-[15px] font-medium text-ink hover:border-brand"
      >
        {t('contact.intake.toggle')}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={'flex-none transition-transform duration-200 ' + (open ? 'rotate-180' : '')}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <div id={panelId} className={(open ? 'flex' : 'hidden') + ' flex-col gap-5 rounded-2xl border border-line bg-white p-4 nav:gap-4'}>
        <p className="m-0 text-sm leading-normal text-muted">{t('contact.intake.intro')}</p>

        {INTAKE_STEPS.map((step) => (
          <fieldset key={step.id} className="m-0 flex flex-col gap-2.5 border-0 p-0">
            <legend className="pb-2.5 text-sm font-medium nav:pb-2">
              {t(`contact.intake.${step.id}.legend`)}
              {step.multi && <span className="font-normal text-muted"> ({t(`contact.intake.${step.id}.hint`)})</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {step.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setAnswers((a) => toggleAnswer(a, step, o))}
                  aria-pressed={answers[step.id].includes(o)}
                  className="chip cursor-pointer"
                >
                  {t(`contact.intake.${step.id}.options.${o}`)}
                </button>
              ))}
            </div>
          </fieldset>
        ))}

        {/* Resultaat: geen bedrag, wel doorlooptijd en de belofte van een indicatie */}
        <div aria-live="polite">
          {answered && (
            <div className="flex flex-col gap-3 rounded-xl bg-lavender p-4">
              <p className="m-0 text-sm font-semibold">{t('contact.intake.result.title')}</p>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px] leading-normal">
                {service && <li>{t('services.lead', { lead: service.lead })}</li>}
                <li>{t('contact.intake.result.indication')}</li>
                {need === 'ai' && <li>{t('contact.intake.result.ai')}</li>}
              </ul>
              <button
                type="button"
                onClick={() => onApply({ subject: service?.subject, summary: buildSummary(answers, copy) })}
                className="min-h-[44px] cursor-pointer self-start rounded-full border-0 bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-deep"
              >
                {t('contact.intake.apply')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
