import { useEffect, useState } from 'react'

/**
 * Korte knooppuntketen van "u" naar "Gerben", in dezelfde stijl als de aanpaklijn: de lijn tekent zich
 * van links naar rechts, de knooppunten verschijnen als de lijn ze bereikt. Totaal ±600 ms.
 * Alleen transform en opacity; bij prefers-reduced-motion staat meteen de eindtoestand.
 * Het eindpunt ("Gerben") is oker (token accent): het resultaat. Decoratief (aria-hidden): de bevestigingstekst ernaast zegt hetzelfde.
 */
const DRAW = [
  { line: [0, 200], node: [200, 100] }, // lijn 1: 0-200 ms, middenknoop: 200-300 ms
  { line: [250, 250], node: [500, 100] }, // lijn 2: 250-500 ms, eindknoop: 500-600 ms
] as const

export default function NodeChain({ from, to }: { from: string; to: string }) {
  const [drawn, setDrawn] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )

  useEffect(() => {
    if (drawn) return
    // Eerst de beginstand laten schilderen, dan pas starten (twee frames)
    let r2 = 0
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setDrawn(true))
    })
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  }, [drawn])

  const timing = (start: number, duration: number) => ({ transitionDuration: `${duration}ms`, transitionDelay: `${start}ms` })
  const node = 'absolute top-0 box-border h-5 w-5 rounded-full border-[5px] transition-[opacity,transform] ease-out '
  const line = 'absolute top-2 h-1 origin-left rounded-[2px] bg-brand transition-transform ease-linear '

  return (
    <div aria-hidden="true" className="relative mb-6 h-5 w-[168px] flex-none">
      <span className={node + 'left-0 border-brand bg-white'} />
      <span className={line + (drawn ? 'scale-x-100' : 'scale-x-0')} style={{ left: 20, width: 54, ...timing(...DRAW[0].line) }} />
      <span
        className={node + 'border-brand bg-white ' + (drawn ? 'scale-100 opacity-100' : 'scale-50 opacity-0')}
        style={{ left: 74, ...timing(...DRAW[0].node) }}
      />
      <span className={line + (drawn ? 'scale-x-100' : 'scale-x-0')} style={{ left: 94, width: 54, ...timing(...DRAW[1].line) }} />
      <span
        className={node + 'border-brand-deep bg-accent ' + (drawn ? 'scale-100 opacity-100' : 'scale-50 opacity-0')}
        style={{ left: 148, ...timing(...DRAW[1].node) }}
      />
      <span className="absolute left-0 top-full mt-1 whitespace-nowrap text-xs text-muted">{from}</span>
      <span className="absolute right-0 top-full mt-1 whitespace-nowrap text-xs text-muted">{to}</span>
    </div>
  )
}
