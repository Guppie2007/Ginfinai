import Image from 'next/image'
import Link from 'next/link'
import { WHATSAPP_URL } from './site'
import { FormEvent, forwardRef, KeyboardEvent, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'next-i18next'
import { asArray } from './asArray'
import NodeChain from './NodeChain'
import { getTurnstileToken } from '../lib/turnstile'

/**
 * Bern, de chatassistent.
 *
 * Met NEXT_PUBLIC_BERN_URL (de Worker in bern/): echte AI, antwoorden worden gestreamd. Zonder die variabele,
 * of zodra de Worker niet antwoordt (fout, verbruikt dagbudget): de terugvaloptie met drie vaste vragen en
 * de knoppen "Stuur door naar Gerben" en WhatsApp (SPEC §7).
 */

type Msg = {
  id: number
  bot: boolean
  text: string
  /** 'lead': bevestiging van een verstuurde aanvraag, met de knooppuntketen */
  kind?: 'chat' | 'note' | 'lead'
}
type QA = { q: string; a: string }

/** Wat Bern in het contactformulier wil invullen (de ids komen van de Worker, zie lib/intake.ts) */
export type BernPrefill = { subject?: string; budget?: string; message: string }

/** open(vraag): opent de chat; met een vraag verschijnt die als eerste bericht (bv. vanuit de hero) */
export type BernHandle = { open: (question?: string) => void }
type Props = {
  /** Een vrije vraag die de bezoeker aan Gerben wil doorsturen: het contactformulier kan ze overnemen */
  onForward?: (question: string) => void
  /** Bern vult het contactformulier in (prefill_contact_form) */
  onPrefill?: (prefill: BernPrefill) => void
}

const BERN_URL = process.env.NEXT_PUBLIC_BERN_URL?.replace(/\/+$/, '')
const MAX_CHARS = 600
const MAX_TURNS = 25

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Geschiedenis voor de Worker: afwisselend bezoeker/Bern, vaste meldingen van de site horen erbij */
function toHistory(list: Msg[]): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = []
  for (const m of list) {
    if (!m.text.trim()) continue
    const role = m.bot ? 'assistant' : 'user'
    const last = out[out.length - 1]
    if (last && last.role === role && role === 'assistant') last.content = (last.content + '\n' + m.text).slice(0, 3900)
    else out.push({ role, content: role === 'user' ? m.text.slice(0, MAX_CHARS) : m.text.slice(0, 3900) })
  }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

const BernChat = forwardRef<BernHandle, Props>(function BernChat({ onForward, onPrefill }, ref) {
  const { t } = useTranslation('common')
  const qa = asArray<QA>(t('bern.questions', { returnObjects: true }))
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [streaming, setStreaming] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [fallback, setFallback] = useState(false)
  const [input, setInput] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)
  const fabRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wasOpen = useRef(false)
  const [thinking, setThinking] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const skipFocusBack = useRef(false)
  const returnTo = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const freeQuestion = useRef('')
  const idCounter = useRef(0)
  // Gesprek-ID: willekeurig per geopende chat, nergens bewaard (de Worker gebruikt het enkel als sleutel voor het anonieme log)
  const convId = useRef(newId())
  const leadNames = useRef<string[]>([])
  const stickToBottom = useRef(true)
  const buffer = useRef('')
  const raf = useRef(0)
  const msgsRef = useRef<Msg[]>([])
  msgsRef.current = msgs

  const aiMode = !!BERN_URL && !fallback
  const mk = (bot: boolean, text: string, kind: Msg['kind'] = 'chat'): Msg => ({ id: ++idCounter.current, bot, text, kind })
  const turns = msgs.filter((m) => !m.bot).length
  const atLimit = turns >= MAX_TURNS

  useImperativeHandle(ref, () => ({
    open: (question) => {
      const active = document.activeElement as HTMLElement | null
      returnTo.current = active && active !== document.body ? active : fabRef.current
      setOpen(true)
      const q = question?.trim()
      if (!q) return
      if (aiMode) return void send(q)
      // Zonder AI kan Bern een vrije vraag niet beantwoorden: eerlijk zeggen en doorverwijzen
      freeQuestion.current = q
      ask({ q, a: t('bern.freeAnswer') })
    },
  }))

  // Focus naar de dialoog bij openen (in AI-modus naar het invoerveld); bij sluiten terug naar het element dat de chat opende
  useEffect(() => {
    if (open) {
      wasOpen.current = true
      ;(aiMode ? inputRef.current : closeRef.current)?.focus()
    } else if (wasOpen.current) {
      wasOpen.current = false
      if (skipFocusBack.current) {
        skipFocusBack.current = false
        return
      }
      const target = returnTo.current && returnTo.current.isConnected ? returnTo.current : fabRef.current
      target?.focus()
    }
    // alleen bij openen/sluiten; een wissel van modus mag de focus niet verplaatsen
  }, [open])

  // Scrollen: zacht bij een nieuw bericht, meteen (zonder animatie) tijdens het streamen, en alleen als de bezoeker onderaan zit
  useEffect(() => {
    const el = listRef.current
    if (!el || !stickToBottom.current) return
    el.scrollTo({ top: el.scrollHeight, behavior: streaming || reducedMotion() ? 'auto' : 'smooth' })
  }, [msgs, thinking, streaming])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      cancelAnimationFrame(raf.current)
    },
    []
  )

  const close = () => setOpen(false)

  // Escape sluit, Tab blijft binnen de dialoog
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') return close()
    if (e.key !== 'Tab' || !dialogRef.current) return
    const items = dialogRef.current.querySelectorAll<HTMLElement>('button, a[href], input')
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  // Terugvaloptie: vast antwoord pas na 600 ms "denken"; bij prefers-reduced-motion meteen en zonder indicator
  const ask = (x: QA) => {
    if (thinking) return
    if (reducedMotion()) {
      setMsgs((m) => [...m, mk(false, x.q), mk(true, x.a)])
      return
    }
    setMsgs((m) => [...m, mk(false, x.q)])
    setThinking(true)
    timer.current = setTimeout(() => {
      setMsgs((m) => [...m, mk(true, x.a)])
      setThinking(false)
    }, 600)
  }

  /** Gestreamde tekst bundelen tot één update per beeldframe (vloeiender dan een render per woord) */
  const flush = useCallback((id: number) => {
    cancelAnimationFrame(raf.current)
    raf.current = 0
    const text = buffer.current
    if (!text) return
    buffer.current = ''
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, text: x.text + text } : x)))
  }, [])

  const send = async (raw: string) => {
    const q = raw.trim().slice(0, MAX_CHARS)
    if (!q || streaming || thinking || msgsRef.current.filter((m) => !m.bot).length >= MAX_TURNS) return
    setInput('')
    setSuggestions([])
    stickToBottom.current = true
    const user = mk(false, q)
    const bot = mk(true, '')
    const history = toHistory([...msgsRef.current, user])
    setMsgs((m) => [...m, user, bot])
    setStreaming(true)

    let shown = false
    let failed = false
    const note = (text: string, kind: Msg['kind'] = 'note') => setMsgs((m) => [...m, mk(true, text, kind)])

    const apply = (ev: { t: string; [k: string]: unknown }) => {
      switch (ev.t) {
        case 'delta':
          shown = true
          buffer.current += String(ev.v ?? '')
          if (!raf.current) raf.current = requestAnimationFrame(() => flush(bot.id))
          break
        case 'suggest':
          setSuggestions(asArray<string>(ev.items).slice(0, 2))
          break
        case 'prefill':
          onPrefill?.({ message: String(ev.message ?? ''), subject: ev.subject as string | undefined, budget: ev.budget as string | undefined })
          note(t('bern.prefilled'))
          document.getElementById('contact')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
          break
        case 'lead':
          if (typeof ev.name === 'string') leadNames.current = [...leadNames.current, ev.name].slice(-3)
          note(t('bern.leadSent'), 'lead')
          break
        case 'lead_error':
          note(t('bern.leadError'))
          break
        case 'limit':
          note(t('bern.limit'))
          break
        case 'error':
          note(t('bern.error'))
          break
        case 'fallback':
          failed = true
          break
      }
    }

    try {
      const token = await getTurnstileToken().catch(() => '')
      const res = await fetch(`${BERN_URL}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history, turnstileToken: token, convId: convId.current, names: leadNames.current }),
      })
      if (res.status === 429) {
        note(t('bern.limit'))
      } else if (!res.ok || !res.body) {
        failed = true
      } else {
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i: number
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const line = buf.slice(0, i).split('\n').find((l) => l.startsWith('data:'))
            buf = buf.slice(i + 2)
            if (!line) continue
            try {
              apply(JSON.parse(line.slice(5)))
            } catch {
              // onvolledig stuk: overslaan
            }
          }
        }
      }
    } catch {
      failed = true
    } finally {
      flush(bot.id)
      // Een leeg antwoord (bv. alleen een tooloproep) of een fout: de lege bel weghalen
      setMsgs((m) => m.filter((x) => x.id !== bot.id || x.text.trim()))
      if (failed && !shown) {
        // Geen enkel woord ontvangen: terug naar de vaste vragen
        setFallback(true)
        note(t('bern.fallback'))
      } else if (failed) {
        note(t('bern.error'))
      }
      setStreaming(false)
      inputRef.current?.focus()
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void send(input)
  }

  const all: Msg[] = [{ id: 0, bot: true, text: t(aiMode ? 'bern.welcomeAi' : 'bern.welcome') }, ...msgs]
  const last = msgs[msgs.length - 1]
  const showThinking = thinking || (streaming && !!last?.bot && !last.text)
  // In AI-modus: aan het begin twee van de vaste vragen als suggestie, daarna de suggesties van Bern (hoogstens twee)
  const chips = aiMode ? (msgs.length === 0 ? qa.slice(0, 2).map((x) => x.q) : suggestions) : []

  const dialog = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('bern.dialog')}
      onKeyDown={onKeyDown}
      className="fixed bottom-4 right-4 nav:bottom-5 nav:right-5 z-30 flex max-h-[calc(100vh-100px)] w-[380px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_16px_40px_rgba(19,14,40,0.22)]"
    >
      <div className="flex items-center gap-3 bg-ink py-3 pl-4 pr-3 text-white">
        <Image src="/brand/bern-avatar.png" alt="" width={40} height={40} className="h-10 w-10" />
        <div className="flex flex-grow flex-col gap-0.5">
          <span className="font-brand text-[17px] font-bold">{t('bern.name')}</span>
          <span className="text-xs text-ondark-2">{t('bern.role')}</span>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label={t('bern.close')}
          className="h-11 w-11 cursor-pointer rounded-xl border-0 bg-transparent text-white hover:bg-ink-3"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mx-auto">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div
        ref={listRef}
        aria-live="polite"
        aria-busy={streaming}
        onScroll={(e) => {
          const el = e.currentTarget
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="flex min-h-[120px] flex-grow flex-col gap-2.5 overflow-y-auto bg-[#FAF9FF] p-4"
      >
        {all.map((m) =>
          m.bot ? (
            m.text ? (
              <div key={m.id} className="flex items-end gap-2">
                <Image src="/brand/bern-avatar.png" alt="" width={28} height={28} className="h-7 w-7 flex-shrink-0" />
                <div className="max-w-[280px] whitespace-pre-wrap break-words rounded-[16px_16px_16px_4px] border border-line bg-white px-3.5 py-2.5 text-sm leading-normal">
                  {m.text}
                  {m.kind === 'lead' && (
                    <div className="mt-3 pb-5">
                      <NodeChain from={t('bern.chainFrom')} to={t('bern.chainTo')} />
                    </div>
                  )}
                </div>
              </div>
            ) : null
          ) : (
            <div key={m.id} className="max-w-[280px] self-end whitespace-pre-wrap break-words rounded-[16px_16px_4px_16px] bg-brand px-3.5 py-2.5 text-sm leading-normal text-white">
              {m.text}
            </div>
          )
        )}
        {showThinking && (
          <div className="flex items-end gap-2">
            <Image src="/brand/bern-avatar.png" alt="" width={28} height={28} className="h-7 w-7 flex-shrink-0" />
            <div className="flex items-center rounded-[16px_16px_16px_4px] border border-line bg-white px-3.5 py-3.5">
              <span className="sr-only">{t('bern.thinking')}</span>
              <svg width="58" height="12" viewBox="0 0 58 12" aria-hidden="true" focusable="false">
                <path className="bern-think" style={{ animationDelay: '150ms' }} d="M10 6h12M36 6h12" stroke="#5B4BD6" strokeWidth="2" strokeLinecap="round" />
                <circle className="bern-think" style={{ animationDelay: '0ms' }} cx="6" cy="6" r="4" fill="#5B4BD6" />
                <circle className="bern-think" style={{ animationDelay: '300ms' }} cx="29" cy="6" r="4" fill="#5B4BD6" />
                <circle className="bern-think" style={{ animationDelay: '600ms' }} cx="52" cy="6" r="4" fill="#5B4BD6" />
              </svg>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-line p-3">
        {aiMode ? (
          <>
            {chips.length > 0 && !streaming && (
              <div className="flex flex-wrap gap-1.5">
                {chips.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void send(q)}
                    className="min-h-[44px] cursor-pointer rounded-full border border-field bg-white px-3 text-left text-[13px] text-[#2C2550] hover:border-brand"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {atLimit ? (
              <p className="m-0 text-sm text-muted">{t('bern.limit')}</p>
            ) : (
              <form onSubmit={onSubmit} className="flex gap-2">
                <label htmlFor="bern-input" className="sr-only">
                  {t('bern.inputLabel')}
                </label>
                <input
                  ref={inputRef}
                  id="bern-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={MAX_CHARS}
                  autoComplete="off"
                  enterKeyHint="send"
                  placeholder={t('bern.inputPlaceholder')}
                  className="min-h-[44px] min-w-0 flex-grow rounded-xl border border-field bg-white px-3 text-base text-ink placeholder:text-muted focus:border-brand"
                />
                <button
                  type="submit"
                  aria-label={t('bern.send')}
                  aria-disabled={streaming || !input.trim()}
                  className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-xl border-0 bg-brand text-white hover:bg-brand-deep aria-disabled:cursor-default aria-disabled:opacity-50"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              </form>
            )}
            <p className="m-0 text-xs leading-snug text-muted">
              {t('bern.privacy')} <Link href="/privacy">{t('bern.privacyLink')}</Link>
            </p>
          </>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {qa.map((x) => (
              <button
                key={x.q}
                type="button"
                onClick={() => ask(x)}
                className="min-h-[44px] cursor-pointer rounded-full border border-field bg-white px-3 text-[13px] text-[#2C2550] hover:border-brand"
              >
                {x.q}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <a
            href="#contact"
            onClick={() => {
              // De pagina scrolt naar het contactformulier: de focus niet terugzetten
              skipFocusBack.current = true
              if (freeQuestion.current) {
                onForward?.(freeQuestion.current)
                freeQuestion.current = ''
              }
              setOpen(false)
            }}
            className="flex min-h-[44px] flex-grow items-center justify-center rounded-xl bg-brand px-3 text-sm font-medium text-white no-underline hover:bg-brand-deep hover:text-white"
          >
            {aiMode ? t('bern.forwardShort') : t('bern.forward')}
          </a>
          <a
            href={WHATSAPP_URL}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-line px-3 text-sm text-ink no-underline hover:border-brand hover:text-ink"
          >
            {t('bern.whatsapp')}
          </a>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* De knop blijft gemonteerd (zodat de focus er na het sluiten naar terug kan) en is verborgen zolang de dialoog open is */}
      <button
        ref={fabRef}
        type="button"
        onClick={(e) => {
          returnTo.current = e.currentTarget
          setOpen(true)
        }}
        aria-label={t('bern.open')}
        aria-hidden={open || undefined}
        tabIndex={open ? -1 : undefined}
        className={
          'fixed bottom-4 right-4 z-30 h-[52px] w-[52px] cursor-pointer rounded-full border-0 bg-transparent p-0 shadow-[0_10px_24px_rgba(19,14,40,0.35)] transition-transform hover:-translate-y-0.5 nav:bottom-5 nav:right-5 nav:h-16 nav:w-16 ' +
          (open ? 'invisible' : '')
        }
      >
        <Image src="/brand/bern-avatar.png" alt="" width={64} height={64} unoptimized className="block h-full w-full" />
      </button>
      {open && dialog}
    </>
  )
})

export default BernChat
