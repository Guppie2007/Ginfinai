/**
 * Cloudflare Turnstile (onzichtbaar) voor Bern. Het script wordt pas geladen bij het eerste bericht dat een
 * bezoeker naar Bern stuurt, niet bij het openen van de pagina. Elk bericht krijgt een vers token
 * (een token is 300 s geldig en eenmalig); de Worker controleert het server-side.
 *
 * Zonder NEXT_PUBLIC_TURNSTILE_SITE_KEY geeft getTurnstileToken() een lege string: de Worker beslist dan zelf.
 */

type TurnstileApi = {
  render(container: HTMLElement, options: Record<string, unknown>): string
  execute(widgetId: string): void
  reset(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TIMEOUT_MS = 15000

type Pending = { resolve: (token: string) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }

let widget: Promise<string> | null = null
let pending: Pending | null = null

const settle = (fn: (p: Pending) => void) => {
  if (!pending) return
  const p = pending
  pending = null
  clearTimeout(p.timer)
  fn(p)
}

function loadWidget(): Promise<string> {
  widget ??= new Promise<string>((resolve, reject) => {
    const mount = () => {
      const box = document.createElement('div')
      // Normaal onzichtbaar; als Cloudflare toch een controle wil tonen, staat die rechtsonder boven de chat
      box.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:50'
      document.body.appendChild(box)
      try {
        const id = window.turnstile!.render(box, {
          sitekey: SITE_KEY,
          execution: 'execute',
          appearance: 'interaction-only',
          callback: (token: string) => settle((p) => p.resolve(token)),
          'error-callback': () => settle((p) => p.reject(new Error('turnstile'))),
          'timeout-callback': () => settle((p) => p.reject(new Error('turnstile'))),
        })
        resolve(id)
      } catch (e) {
        reject(e as Error)
      }
    }
    if (window.turnstile) return mount()
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = mount
    s.onerror = () => reject(new Error('turnstile-script'))
    document.head.appendChild(s)
  })
  // Bij een mislukte start de volgende keer opnieuw proberen
  widget.catch(() => (widget = null))
  return widget
}

export async function getTurnstileToken(): Promise<string> {
  if (!SITE_KEY) return ''
  const id = await loadWidget()
  return new Promise<string>((resolve, reject) => {
    settle((p) => p.reject(new Error('vervangen')))
    pending = { resolve, reject, timer: setTimeout(() => settle((p) => p.reject(new Error('turnstile-timeout'))), TIMEOUT_MS) }
    window.turnstile!.reset(id)
    window.turnstile!.execute(id)
  })
}
