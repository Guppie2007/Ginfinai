import Image from 'next/image'
import { RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'next-i18next'

/**
 * Doorlopende lijn links van de inhoud (logomotief): één knooppunt per sectielabel
 * met attribuut data-rail, vult bij het scrollen. Zichtbaar vanaf 1000 px breed.
 *
 * Bern loopt mee (SPEC §13): een kopje van 32 px volgt het einde van de gevulde lijn met lichte
 * vertraging, blijft ±150 ms "plakken" bij elk knooppunt en kantelt tijdens het bewegen (max. 6°).
 * Het loopt naast de lijn, zodat het de knooppunten en de tekst nooit bedekt. Bij 05 Contact (het
 * laatste knooppunt) parkeert het net boven dat knooppunt, op de as van de lijn, en groeit naar 40 px;
 * één keer per bezoek verschijnt dan 4 s een ballon, in de lege ruimte boven het sectielabel. Alleen transform en opacity.
 * Past het kopje boven het knooppunt niet onder de sticky header (zoals na een klik op "Contact" in het menu, dan staat de sectie
 * meteen onder de header), dan parkeert het eronder, op de as van de lijn. Daar is geen lege ruimte voor een ballon (rechts staat de
 * kop van de sectie), dus de ballon wacht tot het kopje weer boven past. Het kopje komt nooit binnen de header (+8 px).
 * Op een donkere sectie (04 Over mij) krijgt het een lichte ring (2 px, brand-200) en een lichte cirkel erachter: alleen opacity.
 * Bij een grote sprong (End, Home, menu-anker) springt het kopje niet zichtbaar mee: het fadet uit (100 ms), loopt onzichtbaar
 * mee met de lijnvulling en fadet weer in (150 ms) zodra die stilstaat (hoogstens 250 ms wachten). Bij prefers-reduced-motion springt het
 * kopje zonder animatie naar het dichtstbijzijnde knooppunt en komt er geen ballon.
 */
type Rail = { ys: number[]; fill: number; dark: [number, number][] }

const NODE = 22 // diameter van een knooppunt (px)
const LINE_X = NODE / 2 // middenas van de lijn binnen het spoor
const HEAD = 32 // kopje onderweg
const HEAD_BIG = 40 // kopje bij Contact
const SIDE_X = LINE_X + NODE / 2 + 2 + HEAD / 2 // naast de knooppunten, 2 px speling
const PARK_Y = -(NODE / 2 + 4 + HEAD_BIG / 2) // boven het laatste knooppunt (in de lege ruimte boven het label), 4 px speling
const PARK_BELOW_Y = NODE / 2 + 4 + HEAD_BIG / 2 // ... of eronder, als boven geen plaats is onder de header
const RING = 2 // lichte ring op donkere achtergrond (px)
const HEADER_GAP = 8 // het kopje (met ring) blijft minstens zoveel px onder de sticky header
const HEADER_HYST = 16 // en komt pas weer boven het knooppunt als het zoveel meer ruimte heeft (tegen heen en weer springen)
const HOLD_MS = 150 // "plakken" bij een knooppunt
const HOLD_MAX_SPEED = 600 // px/s: sneller scrollen dan dit en Bern plakt nooit
const SPEED_WINDOW_MS = 100 // scrollsnelheid gemeten over de laatste ±100 ms
const MAX_LAG = 120 // px: zo ver mag het kopje hoogstens achter de lijnvulling lopen
const RATE_MIN = 0.12 // volgfactor per frame bij kleine achterstand
const RATE_MAX = 0.35 // ... en bij de maximale achterstand
const JUMP_PX = 100 // moet het kopje in één frame meer dan dit verplaatsen (klem op de lijn), dan niet zichtbaar springen maar uit- en infaden
const FADE_OUT_MS = 100
const FADE_IN_MS = 150
const FADE_WAIT_MS = 250 // onzichtbaar wachten tot de lijnvulling stilstaat, hoogstens zo lang
const MAX_TILT = 6 // graden
const BALLOON_MS = 4000
const BALLOON_KEY = 'bern-rail-balloon'

type Pose = { x: number; y: number; s: number; arrived: boolean; below: boolean }

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const visible = () => window.matchMedia('(min-width: 1000px)').matches

export default function ProgressRail({ wrap, onOpenBern }: { wrap: RefObject<HTMLDivElement | null>; onOpenBern?: () => void }) {
  const { t } = useTranslation('common')
  const [rail, setRail] = useState<{ ys: number[]; lit: number }>({ ys: [], lit: 0 })
  const [balloon, setBalloon] = useState(false)

  const geo = useRef<Rail>({ ys: [], fill: 0, dark: [] })
  const posRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLButtonElement>(null)
  const ringRef = useRef<HTMLSpanElement>(null)
  const scrollLog = useRef<{ t: number; y: number }[]>([])
  const anim = useRef({ x: SIDE_X, y: 0, deg: 0, vel: 0, s: 1, holdUntil: 0, holdY: 0, stuck: -1, fade: 0, ft: 0, op: 1, prevFill: 0, fillStill: 0, raf: 0, last: 0, placed: false, arrived: false, below: false, dark: false })
  const balloonShown = useRef(false)
  const pendingBalloon = useRef(false)
  const balloonTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /** Waar het kopje hoort te zijn voor de huidige scrollstand */
  const pose = useCallback((): Pose => {
    const { ys, fill } = geo.current
    const last = ys[ys.length - 1]
    // Boven het knooppunt als het kopje daar onder de sticky header past, anders eronder (met hysterese)
    const wrapTop = wrap.current?.getBoundingClientRect().top ?? 0
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    const topIfAbove = wrapTop + last + PARK_Y - HEAD_BIG / 2 - RING
    const fits = topIfAbove >= headerBottom + HEADER_GAP + (anim.current.below ? HEADER_HYST : 0)
    const park: Pose = { x: LINE_X, y: last + (fits ? PARK_Y : PARK_BELOW_Y), s: HEAD_BIG / HEAD, arrived: true, below: !fits }
    if (reduced()) {
      // Zonder animatie: het dichtstbijzijnde knooppunt bij het einde van de gevulde lijn
      const end = ys[0] + fill
      const i = ys.reduce((best, y, k) => (Math.abs(y - end) < Math.abs(ys[best] - end) ? k : best), 0)
      return i === ys.length - 1 ? park : { x: SIDE_X, y: ys[i], s: 1, arrived: false, below: false }
    }
    const end = ys[0] + fill
    // Kleine hysterese, zodat het kopje niet heen en weer springt rond de aankomstdrempel
    const arrived = end >= last - (anim.current.arrived ? 90 : 40)
    return arrived ? park : { x: SIDE_X, y: end, s: 1, arrived: false, below: false }
  }, [wrap])

  /** Doorzichtigheid van het kopje (alleen opacity); 1 = geen inline stijl nodig */
  const writeOpacity = useCallback((o: number) => {
    anim.current.op = o
    if (headRef.current) headRef.current.style.opacity = o >= 1 ? '' : o.toFixed(3)
  }, [])

  /** De gevulde lijn: alleen een transform (de volle balk schuift omhoog achter een afgeknipt venster) */
  const writeFill = useCallback(() => {
    const { ys, fill } = geo.current
    if (!fillRef.current || ys.length < 2) return
    const len = ys[ys.length - 1] - ys[0]
    fillRef.current.style.transform = `translate3d(0, ${(fill - len).toFixed(2)}px, 0)`
  }, [])

  const write = useCallback((x: number, y: number, deg: number, s: number) => {
    if (posRef.current) posRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
    if (headRef.current) headRef.current.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${s.toFixed(3)})`
    // Lichte ring alleen als het kopje (deels) op een donkere sectie staat; alleen opacity, de CSS-overgang doet de rest
    const r = (HEAD * s) / 2 + RING
    const dark = geo.current.dark.some(([a, b]) => y + r > a && y - r < b)
    if (dark !== anim.current.dark) {
      anim.current.dark = dark
      if (ringRef.current) ringRef.current.style.opacity = dark ? '1' : '0'
    }
  }, [])

  // Aankomst bij Contact: de ballon wacht tot het kopje echt in beeld staat (niet onder de sticky header,
  // zoals na een klik op "Contact" in het menu), en verschijnt dan één keer per bezoek.
  const arrive = useCallback(() => {
    if (!reduced() && !balloonShown.current) pendingBalloon.current = true
  }, [])

  const tryBalloon = useCallback(() => {
    const el = headRef.current
    if (!pendingBalloon.current || balloonShown.current || !el || anim.current.fade !== 0 || anim.current.below) return
    const r = el.getBoundingClientRect()
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    if (r.top < headerBottom + 4 || r.bottom > window.innerHeight) return
    pendingBalloon.current = false
    balloonShown.current = true
    try {
      if (sessionStorage.getItem(BALLOON_KEY)) return
      sessionStorage.setItem(BALLOON_KEY, '1')
    } catch {
      // sessionStorage kan geblokkeerd zijn (privacymodus): dan geldt het alleen voor deze paginabeurt
    }
    setBalloon(true)
    balloonTimer.current = setTimeout(() => setBalloon(false), BALLOON_MS)
  }, [])

  /** Parkeert het kopje onder het knooppunt, dan is er geen plaats voor de ballon (rechts staat tekst): een zichtbare ballon verdwijnt */
  const commitBelow = useCallback((below: boolean) => {
    anim.current.below = below
    if (below && balloonTimer.current) {
      clearTimeout(balloonTimer.current)
      balloonTimer.current = undefined
      setBalloon(false)
    }
  }, [])

  /** Scrollsnelheid (px/s) over de laatste ±100 ms: huidige stand tegenover de stand van ±100 ms geleden */
  const scrollSpeed = useCallback((now: number) => {
    const log = scrollLog.current
    let base = log[0]
    for (const e of log) {
      if (e.t <= now - SPEED_WINDOW_MS) base = e
      else break
    }
    if (!base) return 0
    const dt = Math.max(16, now - base.t)
    return (Math.abs(window.scrollY - base.y) / dt) * 1000
  }, [])

  const frame = useCallback(
    (now: number) => {
      const a = anim.current
      a.raf = 0
      const g = geo.current
      if (g.ys.length < 2 || !posRef.current) return
      // Verse lijnvulling voor dit frame: meet() draait na deze lus, en bij snel scrollen is één frame oud al >100 px te laat
      const w = wrap.current
      if (w) {
        const pos = window.innerHeight * 0.55 - w.getBoundingClientRect().top
        g.fill = Math.max(0, Math.min(g.ys[g.ys.length - 1] - g.ys[0], pos - g.ys[0]))
        writeFill()
      }
      const tgt = pose()
      if (tgt.arrived) commitBelow(tgt.below)
      const dt = Math.min(48, a.last ? now - a.last : 16.7)
      a.last = now
      a.fillStill = Math.abs(g.fill - a.prevFill) < 0.5 ? a.fillStill + 1 : 0
      a.prevFill = g.fill

      // Grote sprong (End, Home, klik op een menu-anker): niet zichtbaar springen. Eerst uitfaden op de oude plek, dan
      // onzichtbaar (zonder kanteling) meelopen met de lijnvulling, en daar weer infaden. De 120 px-regel rust zolang het kopje onzichtbaar is.
      if (a.fade === 1) {
        const o = 1 - (now - a.ft) / FADE_OUT_MS
        if (o > 0) {
          writeOpacity(o)
          write(a.x, a.y, a.deg, a.s)
          a.raf = requestAnimationFrame(frame)
          return
        }
        a.fade = 2
        a.ft = now
        writeOpacity(0)
      }
      if (a.fade === 2) {
        a.x = tgt.x
        a.y = tgt.y
        a.s = tgt.s
        a.deg = 0
        a.vel = 0
        a.stuck = -1
        a.holdUntil = 0
        if (tgt.arrived && !a.arrived) arrive()
        a.arrived = tgt.arrived
        write(a.x, a.y, 0, a.s)
        // Weer tonen zodra de lijnvulling stilstaat (2 frames), of na hoogstens 250 ms
        if (a.fillStill >= 2 || now - a.ft >= FADE_WAIT_MS) {
          a.fade = 3
          a.ft = now
        }
        a.raf = requestAnimationFrame(frame)
        return
      }
      if (a.fade === 3) {
        const o = Math.min(1, (now - a.ft) / FADE_IN_MS)
        writeOpacity(o)
        if (o >= 1) a.fade = 0
      }
      // Lichte vertraging, onafhankelijk van de framesnelheid: hoe groter de achterstand, hoe sneller het kopje inhaalt
      const rate = RATE_MIN + (RATE_MAX - RATE_MIN) * Math.min(1, Math.abs(tgt.y - a.y) / MAX_LAG)
      const fast = scrollSpeed(now) >= HOLD_MAX_SPEED
      const k = 1 - Math.pow(1 - rate, dt / 16.7)
      const prevY = a.y
      // Een lopende pauze breekt meteen af zodra de bezoeker weer snel scrolt
      if (fast) a.holdUntil = 0
      const holding = now < a.holdUntil

      let ny = holding ? a.holdY : a.y + (tgt.y - a.y) * k
      const nx = a.x + (tgt.x - a.x) * k

      // Plakken: loopt het kopje over een knooppunt, dan blijft het daar ±150 ms staan
      // Alleen bij lage scrollsnelheid
      if (!holding && !tgt.arrived && !fast) {
        let hit = -1
        for (let i = 0; i < g.ys.length; i++) {
          if (i === a.stuck) continue
          if ((prevY - g.ys[i]) * (ny - g.ys[i]) < 0 && (hit < 0 || Math.abs(prevY - g.ys[i]) < Math.abs(prevY - g.ys[hit]))) hit = i
        }
        if (hit >= 0) {
          a.stuck = hit
          a.holdUntil = now + HOLD_MS
          a.holdY = g.ys[hit]
          ny = g.ys[hit]
        }
      }
      if (a.stuck >= 0 && Math.abs(ny - g.ys[a.stuck]) > 40) a.stuck = -1

      // Achterstand nooit meer dan ±120 px: is ze groter, dan staat het kopje direct op die grens (en vervalt een pauze)
      // (gemeten t.o.v. het einde van de gevulde lijn, ook als het kopje bij Contact net erboven parkeert)
      const lineEnd = g.ys[0] + g.fill
      if (Math.abs(lineEnd - ny) > MAX_LAG) {
        const clamped = lineEnd - Math.sign(lineEnd - ny) * MAX_LAG
        if (Math.abs(clamped - prevY) > JUMP_PX) {
          // de klem zou het kopje in één frame ver laten springen: faden in plaats van springen
          a.fade = 1
          a.ft = now - (1 - a.op) * FADE_OUT_MS
          ny = prevY
        } else {
          ny = clamped
        }
        a.holdUntil = 0
      }

      // Kantelen naar de eigen bewegingsrichting, tot max. 6°. De snelheid wordt eerst afgevlakt (en een sprong door
      // plakken of de grens telt niet vol mee), zodat de kanteling niet schokt bij het afremmen.
      const vy = Math.max(-12, Math.min(12, (ny - prevY) * (16.7 / dt)))
      a.vel += (vy - a.vel) * (1 - Math.pow(1 - 0.18, dt / 16.7))
      const wantDeg = Math.max(-MAX_TILT, Math.min(MAX_TILT, a.vel * 0.8))
      a.deg += (wantDeg - a.deg) * (1 - Math.pow(1 - 0.2, dt / 16.7))
      a.s += (tgt.s - a.s) * k
      a.x = nx
      a.y = ny

      if (tgt.arrived && !a.arrived) arrive()
      a.arrived = tgt.arrived

      const settled =
        a.fade === 0 &&
        now >= a.holdUntil && Math.abs(tgt.y - ny) < 0.3 && Math.abs(tgt.x - nx) < 0.3 && Math.abs(a.deg) < 0.05 && Math.abs(tgt.s - a.s) < 0.002
      if (settled) {
        a.x = tgt.x
        a.y = tgt.y
        a.deg = 0
        a.vel = 0
        a.s = tgt.s
        a.last = 0
        write(a.x, a.y, 0, a.s)
        tryBalloon()
        return
      }
      write(a.x, a.y, a.deg, a.s)
      tryBalloon()
      a.raf = requestAnimationFrame(frame)
    },
    [pose, arrive, write, writeOpacity, tryBalloon, scrollSpeed, wrap, writeFill, commitBelow]
  )

  /** Kopje bijwerken na een nieuwe meting: animeren, of bij reduced motion meteen plaatsen */
  const update = useCallback(
    (snap: boolean) => {
      const a = anim.current
      if (geo.current.ys.length < 2 || !posRef.current || !visible()) return
      if (snap || reduced() || !a.placed) {
        const p = pose()
        if (p.arrived) commitBelow(p.below)
        cancelAnimationFrame(a.raf)
        a.raf = 0
        a.x = p.x
        a.y = p.y
        a.s = p.s
        a.deg = 0
        a.vel = 0
        a.stuck = -1
        a.holdUntil = 0
        a.last = 0
        a.fade = 0
        writeOpacity(1)
        a.placed = true
        write(a.x, a.y, 0, a.s)
        if (p.arrived && !a.arrived) arrive()
        a.arrived = p.arrived
        tryBalloon()
        return
      }
      if (!a.raf) a.raf = requestAnimationFrame(frame)
    },
    [pose, frame, arrive, write, writeOpacity, tryBalloon, commitBelow]
  )

  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      const w = wrap.current
      if (!w) return
      const wr = w.getBoundingClientRect()
      const ys = Array.from(w.querySelectorAll<HTMLElement>('[data-rail]')).map((el) => {
        const b = el.getBoundingClientRect()
        return Math.round(b.top - wr.top + b.height / 2)
      })
      if (ys.length < 2) return
      const pos = window.innerHeight * 0.55 - wr.top
      const fill = Math.max(0, Math.min(ys[ys.length - 1] - ys[0], pos - ys[0]))
      // Donkere secties (achtergrond met lage helderheid), voor de lichte ring om het kopje
      const dark: [number, number][] = []
      w.querySelectorAll<HTMLElement>('section').forEach((sec) => {
        let el: HTMLElement | null = sec
        let m: RegExpMatchArray | null = null
        while (el) {
          const bg = getComputedStyle(el).backgroundColor
          m = bg.match(/rgba?\(([^)]+)\)/)
          if (m && (m[1].split(',').length < 4 || parseFloat(m[1].split(',')[3]) > 0.5)) break
          m = null
          el = el.parentElement
        }
        if (!m) return
        const [r, g, b] = m[1].split(',').map((v) => parseFloat(v))
        if ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 >= 0.35) return
        const b2 = sec.getBoundingClientRect()
        dark.push([Math.round(b2.top - wr.top), Math.round(b2.bottom - wr.top)])
      })
      geo.current = { ys, fill, dark }
      // React alleen opnieuw renderen als het aantal brandende knooppunten of de meting verandert; de lijn zelf gaat rechtstreeks
      const lit = ys.filter((y) => fill >= y - ys[0] - 1).length
      setRail((prev) => (prev.lit !== lit || prev.ys.join() !== ys.join() ? { ys, lit } : prev))
      // Draait de animatielus, dan schrijft zij de vulling samen met het kopje (anders lopen die een frame uit de pas)
      if (reduced() || !visible() || !anim.current.placed) writeFill()
      update(false)
    }
    const onChange = () => {
      const now = performance.now()
      const log = scrollLog.current
      log.push({ t: now, y: window.scrollY })
      while (log.length > 2 && log[1].t < now - 300) log.shift()
      if (!raf) raf = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onChange, { passive: true })
    window.addEventListener('resize', onChange)
    // Opnieuw meten zodra lettertypes en afbeeldingen geladen zijn
    const ro = 'ResizeObserver' in window ? new ResizeObserver(onChange) : null
    if (ro && wrap.current) ro.observe(wrap.current)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onChange)
      window.removeEventListener('resize', onChange)
      ro?.disconnect()
    }
  }, [wrap, update, writeFill])

  // Het kopje verschijnt pas in de DOM nadat het spoor gemeten is: dan meteen op de juiste plek zetten (zonder animatie)
  const ready = rail.ys.length >= 2
  useEffect(() => {
    if (ready) {
      writeFill()
      update(true)
    }
  }, [ready, update, writeFill])

  useEffect(
    () => () => {
      cancelAnimationFrame(anim.current.raf)
      clearTimeout(balloonTimer.current)
    },
    []
  )

  if (rail.ys.length < 2) return null
  const top = rail.ys[0]
  const len = rail.ys[rail.ys.length - 1] - top

  return (
    <div className="pointer-events-none absolute bottom-0 top-0 z-[2] hidden w-[22px] rail:block" style={{ left: 'max(24px, calc((100% - 1280px) / 2 - 44px))' }}>
      <div aria-hidden="true" className="absolute inset-0">
        <div className="absolute left-2 w-1.5 rounded-[3px] bg-brand/[0.22]" style={{ top, height: len }} />
        <div className="absolute left-2 w-1.5 overflow-hidden" style={{ top, height: len }}>
          <div ref={fillRef} className="h-full w-full rounded-[3px] bg-brand will-change-transform" />
        </div>
        {rail.ys.map((y, i) => {
          const on = i < rail.lit
          const last = i === rail.ys.length - 1
          return (
            <span
              key={i}
              className="absolute left-0 box-border h-[22px] w-[22px] rounded-full border-[6px] transition-[transform,border-color,background-color] duration-200 [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
              style={{
                top: y,
                transform: `translateY(-50%) scale(${on ? 1 : 0.8})`,
                borderColor: on ? (last ? '#3F31B8' : '#5B4BD6') : '#B9B1E0',
                background: on && last ? '#C9C0FF' : '#FFFFFF',
              }}
            >
              {/* "U bent hier": okeren kern (±40% van de knoop) in het knooppunt waar de lijnvulling nu is; alleen opacity, 150 ms */}
              <span
                className="absolute left-1/2 top-1/2 h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent transition-opacity duration-150 motion-reduce:transition-none"
                style={{ opacity: i === rail.lit - 1 ? 1 : 0 }}
              />
            </span>
          )
        })}
      </div>

      {/* Bern: positie en kanteling worden per frame rechtstreeks in de stijl gezet (geen React-render per frame) */}
      <div ref={posRef} className="absolute left-0 top-0 z-[3] h-0 w-0 will-change-transform">
        <button
          ref={headRef}
          type="button"
          onClick={onOpenBern}
          aria-label={t('bern.rail.open')}
          className="pointer-events-auto absolute -left-4 -top-[22px] flex h-[44px] w-8 cursor-pointer items-center justify-center rounded-2xl border-0 bg-transparent p-0"
        >
          <span className="pointer-events-none relative block h-8 w-8">
            {/* Op een donkere sectie: lichte cirkel erachter en een ring van 2 px in brand-200; verder onzichtbaar (alleen opacity) */}
            <span
              ref={ringRef}
              aria-hidden="true"
              className="absolute -inset-0.5 rounded-full border-2 border-brand-200 bg-brand-200/25 opacity-0 transition-opacity duration-150 motion-reduce:transition-none"
            />
            <Image src="/brand/bern-avatar.png" alt="" width={64} height={64} unoptimized className="relative block h-8 w-8" />
          </span>
        </button>
        {/* Ballon: live-regio blijft gemonteerd zodat de tekst voorgelezen wordt zodra ze verschijnt */}
        <div role="status" className="pointer-events-none absolute left-7 top-0 -translate-y-1/2">
          <span
            className={
              'relative block whitespace-nowrap rounded-2xl border border-line bg-white px-3.5 py-2 text-sm text-ink shadow-[0_8px_24px_rgba(19,14,40,0.14)] transition-opacity duration-200 ' +
              (balloon ? 'opacity-100' : 'opacity-0')
            }
          >
            {balloon && t('bern.rail.balloon')}
            <span aria-hidden="true" className="absolute -left-1 top-1/2 -mt-1 h-2 w-2 rotate-45 border-b border-l border-line bg-white" />
          </span>
        </div>
      </div>
    </div>
  )
}
