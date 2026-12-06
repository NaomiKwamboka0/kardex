import { useId } from "react"
import { cn } from "@/lib/utils"

/* Hand-drawn SVG scenes. They keep their own night palette so they look the same in light and dark mode. */
const INK = "#1B1A5E"
const NIGHT = "#2B2A86"
const LAMP = "#F4B63F"
const CREAM = "#FBF8F1"
const SHUKA = "#C8362B"

function Bed({ x, y, lit, s = 1 }: { x: number; y: number; lit?: boolean; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} strokeLinecap="round" strokeLinejoin="round">
      <rect x="0" y="22" width="64" height="9" rx="4" fill={lit ? CREAM : "#8D8CD6"} />
      <rect x="-2" y="6" width="8" height="38" rx="4" fill={lit ? LAMP : "#6F6EC0"} />
      <rect x="58" y="14" width="8" height="30" rx="4" fill={lit ? LAMP : "#6F6EC0"} />
      <rect x="6" y="12" width="20" height="10" rx="5" fill={CREAM} opacity={lit ? 1 : 0.7} />
      <path d="M26 22h30a6 6 0 0 1 6 6v3H26z" fill={lit ? SHUKA : "#5A59B0"} />
    </g>
  )
}

/** The welcome scene: a ward at night, a lamp moving down the row, one path through the three questions. */
export function HeroScene({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 360 230" role="img" aria-label="A ward at night. A nurse's lamp lights three beds in turn." className={cn("w-full rounded-3xl", className)}>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={INK} /><stop offset="1" stopColor={NIGHT} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={LAMP} stopOpacity=".85" /><stop offset=".55" stopColor={LAMP} stopOpacity=".18" /><stop offset="1" stopColor={LAMP} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="230" fill={`url(#${id}-sky)`} />
      {[[34, 28], [92, 54], [150, 22], [236, 40], [300, 24], [330, 70], [60, 90]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 1.1} fill={CREAM} className="twinkle" style={{ animationDelay: `${i * 0.45}s` }} />
      ))}
      <g>
        <circle cx="304" cy="52" r="22" fill={CREAM} />
        <circle cx="314" cy="46" r="19" fill={INK} />
      </g>
      {/* window frame and floor */}
      <rect x="0" y="176" width="360" height="54" fill={INK} opacity=".7" />
      <path d="M0 176h360" stroke="#6F6EC0" strokeWidth="2" opacity=".5" />
      {/* the path through the three questions */}
      <path d="M58 118 C 110 70, 150 70, 180 118 S 250 160, 302 118" fill="none" stroke={LAMP} strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" className="dash" />
      {/* lamp glow sweeping across the row */}
      <g className="lamp-sweep">
        <circle cx="60" cy="150" r="74" fill={`url(#${id}-glow)`} />
      </g>
      <Bed x={28} y={138} lit />
      <Bed x={148} y={138} />
      <Bed x={268} y={138} />
      {[[60, 118, "1"], [180, 118, "2"], [300, 118, "3"]].map(([x, y, n]) => (
        <g key={n} transform={`translate(${x} ${y})`}>
          <circle r="15" fill={LAMP} />
          <text textAnchor="middle" y="6" fontSize="17" fontWeight="800" fill={INK} fontFamily="inherit">{n}</text>
        </g>
      ))}
      {/* the lamp itself */}
      <g transform="translate(121 192)">
        <rect x="-5" y="0" width="10" height="26" rx="5" fill="#8D8CD6" />
        <path d="M-16 0a16 16 0 0 1 32 0z" fill={LAMP} />
      </g>
    </svg>
  )
}

/** One picture per question. */
export function StepArt({ step, className }: { step: "found" | "did" | "next"; className?: string }) {
  return (
    <svg viewBox="0 0 300 170" role="img" aria-label={{ found: "A bed with a heartbeat line and a magnifying glass", did: "A speech bubble with a smiling face and a tick", next: "A moon handing a clipboard to the sun" }[step]}
      className={cn("w-full rounded-3xl", className)} strokeLinecap="round" strokeLinejoin="round">
      <rect width="300" height="170" fill={step === "next" ? INK : NIGHT} />
      <circle cx="40" cy="30" r="90" fill={LAMP} opacity=".08" />
      {step === "found" && (
        <g>
          <Bed x={36} y={78} lit s={1.5} />
          <path d="M20 52h58l10-26 14 48 12-34 10 12h96" fill="none" stroke={LAMP} strokeWidth="4" className="dash-draw" />
          <g transform="translate(212 92)">
            <circle r="30" fill="none" stroke={CREAM} strokeWidth="7" />
            <path d="M22 22l24 24" stroke={CREAM} strokeWidth="9" />
            <circle r="22" fill={CREAM} opacity=".12" />
          </g>
        </g>
      )}
      {step === "did" && (
        <g>
          <path d="M52 36h196a14 14 0 0 1 14 14v56a14 14 0 0 1-14 14H128l-34 24v-24H52a14 14 0 0 1-14-14V50a14 14 0 0 1 14-14z" fill={CREAM} />
          <circle cx="112" cy="76" r="5" fill={INK} /><circle cx="152" cy="76" r="5" fill={INK} />
          <path d="M108 98q24 20 48 0" fill="none" stroke={INK} strokeWidth="5" />
          <circle cx="218" cy="72" r="24" fill={LAMP} />
          <path d="M207 72l8 9 15-17" fill="none" stroke={INK} strokeWidth="6" className="dash-draw" />
        </g>
      )}
      {step === "next" && (
        <g>
          <g transform="translate(66 62)"><circle r="30" fill={CREAM} /><circle cx="12" cy="-6" r="26" fill={INK} /></g>
          <g transform="translate(236 62)">
            <circle r="20" fill={LAMP} />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M0 -30v-9" stroke={LAMP} strokeWidth="5" transform={`rotate(${a})`} />)}
          </g>
          <rect x="116" y="74" width="68" height="64" rx="10" fill={CREAM} />
          <rect x="136" y="68" width="28" height="14" rx="7" fill={SHUKA} />
          <path d="M130 100h40M130 114h28" stroke={NIGHT} strokeWidth="5" opacity=".5" />
          <path d="M96 62h22M190 62h22" stroke={LAMP} strokeWidth="4" strokeDasharray="1 8" />
        </g>
      )}
    </svg>
  )
}

/** The 24 hour dial: three shifts around the clock, a marker where we are now. */
export function ShiftDial({ now, shift, size = 108 }: { now: string; shift: string; size?: number }) {
  const [h, m] = (now.split(/[ T]/)[1] ?? "00:00").split(":").map(Number)
  const hour = h + m / 60
  const R = 42
  const pt = (hr: number, r = R) => {
    const a = (hr / 24) * Math.PI * 2 - Math.PI / 2
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]
  }
  const arc = (a: number, b: number) => {
    const [x1, y1] = pt(a), [x2, y2] = pt(b)
    return `M${x1} ${y1}A${R} ${R} 0 ${b - a > 12 ? 1 : 0} 1 ${x2} ${y2}`
  }
  const [mx, my] = pt(hour)
  const colours: Record<string, string> = { Morning: LAMP, Afternoon: "#F08A5D", Night: "#8D8CD6" }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${shift} shift, ${h}:${String(m).padStart(2, "0")}`} strokeLinecap="round">
      <circle cx="50" cy="50" r="48" fill={INK} />
      {[["Morning", 7, 14], ["Afternoon", 14, 21], ["Night", 21, 31]].map(([name, a, b]) => (
        <path key={name} d={arc(Number(a), Number(b))} fill="none" stroke={colours[String(name)]} strokeWidth={name === shift ? 9 : 5} opacity={name === shift ? 1 : 0.45} />
      ))}
      <circle cx={mx} cy={my} r="5.5" fill={CREAM} stroke={INK} strokeWidth="2" className="pulse-dot" />
      <text x="50" y="49" textAnchor="middle" fontSize="11" fontWeight="800" fill={CREAM} fontFamily="inherit">{shift}</text>
      <text x="50" y="62" textAnchor="middle" fontSize="8" fill={CREAM} opacity=".7" fontFamily="inherit">{`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`}</text>
    </svg>
  )
}

/** Small bed for tiles. */
export function BedIcon({ className, lit }: { className?: string; lit?: boolean }) {
  return (
    <svg viewBox="0 0 70 50" className={className} aria-hidden strokeLinecap="round">
      <g transform="translate(2 2) scale(1)">
        <rect x="0" y="22" width="64" height="9" rx="4" fill="currentColor" opacity=".35" />
        <rect x="-2" y="8" width="8" height="34" rx="4" fill="currentColor" opacity=".6" />
        <rect x="58" y="16" width="8" height="26" rx="4" fill="currentColor" opacity=".6" />
        <rect x="8" y="12" width="18" height="9" rx="4.5" fill="currentColor" opacity=".9" />
        <path d="M26 22h30a6 6 0 0 1 6 6v3H26z" fill={lit ? LAMP : "currentColor"} />
      </g>
    </svg>
  )
}

/** Empty ward. */
export function EmptyWard({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 120" className={cn("mx-auto w-56", className)} aria-hidden strokeLinecap="round">
      <circle cx="110" cy="60" r="58" fill={LAMP} opacity=".16" />
      <g transform="translate(46 46) scale(1.1)"><Bed x={0} y={0} lit /></g>
      <path d="M170 24v-8M182 34h8M158 34h-8" stroke={LAMP} strokeWidth="4" />
    </svg>
  )
}

/** Everyone has a note: a quiet star burst, played once. */
export function AllDone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={cn("size-12", className)} aria-hidden strokeLinecap="round">
      <circle cx="30" cy="30" r="18" fill={LAMP} className="pop" />
      <path d="M21 31l6 7 12-14" fill="none" stroke={INK} strokeWidth="5" strokeLinejoin="round" className="dash-draw" />
      {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d="M30 4v7" stroke={LAMP} strokeWidth="3.5" transform={`rotate(${a} 30 30)`} className="ray" />)}
    </svg>
  )
}
