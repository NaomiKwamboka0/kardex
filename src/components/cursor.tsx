import { useEffect, useRef } from "react"

/**
 * Cursor effects, mouse only (never on touch, never with reduced motion):
 * a lamp glow that trails the pointer, a ring that grows over anything you can press,
 * a flash where you click, a spotlight inside cards marked data-spot, and a gentle tilt on data-tilt.
 * The real cursor stays, so nothing is hidden from anyone.
 */
export function CursorFx() {
  const glow = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const g = glow.current!, r = ring.current!
    let tx = -200, ty = -200, gx = tx, gy = ty, raf = 0, shown = false

    const loop = () => {
      gx += (tx - gx) * 0.14; gy += (ty - gy) * 0.14
      g.style.transform = `translate3d(${gx - 160}px,${gy - 160}px,0)`
      r.style.transform = `translate3d(${tx - 16}px,${ty - 16}px,0)`
      raf = requestAnimationFrame(loop)
    }
    const press = (el: Element | null) => Boolean(el?.closest("a,button,[role=button],input,textarea,select,summary,label"))

    const move = (e: PointerEvent) => {
      tx = e.clientX; ty = e.clientY
      if (!shown) { shown = true; g.style.opacity = "1"; r.style.opacity = "1"; gx = tx; gy = ty }
      const el = e.target as Element | null
      r.dataset.on = press(el) ? "1" : "0"
      const spot = el?.closest<HTMLElement>("[data-spot]")
      if (spot) {
        const b = spot.getBoundingClientRect()
        spot.style.setProperty("--mx", `${e.clientX - b.left}px`)
        spot.style.setProperty("--my", `${e.clientY - b.top}px`)
      }
      const tilt = el?.closest<HTMLElement>("[data-tilt]")
      if (tilt) {
        const b = tilt.getBoundingClientRect()
        const px = (e.clientX - b.left) / b.width - 0.5, py = (e.clientY - b.top) / b.height - 0.5
        tilt.style.setProperty("--ry", `${(px * 7).toFixed(2)}deg`)
        tilt.style.setProperty("--rx", `${(-py * 7).toFixed(2)}deg`)
      }
    }
    const out = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest<HTMLElement>("[data-tilt]")
      if (t) { t.style.setProperty("--rx", "0deg"); t.style.setProperty("--ry", "0deg") }
    }
    const leave = () => { shown = false; g.style.opacity = "0"; r.style.opacity = "0" }
    const down = (e: PointerEvent) => {
      const f = document.createElement("span")
      f.className = "click-flash"
      f.style.left = `${e.clientX}px`; f.style.top = `${e.clientY}px`
      document.body.appendChild(f)
      f.addEventListener("animationend", () => f.remove(), { once: true })
      r.dataset.down = "1"
    }
    const up = () => { r.dataset.down = "0" }

    addEventListener("pointermove", move, { passive: true })
    addEventListener("pointerout", out, { passive: true })
    addEventListener("pointerdown", down, { passive: true })
    addEventListener("pointerup", up, { passive: true })
    document.documentElement.addEventListener("pointerleave", leave)
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener("pointermove", move); removeEventListener("pointerout", out)
      removeEventListener("pointerdown", down); removeEventListener("pointerup", up)
      document.documentElement.removeEventListener("pointerleave", leave)
    }
  }, [])

  return (
    <>
      <div ref={glow} className="cursor-glow" aria-hidden />
      <div ref={ring} className="cursor-ring" aria-hidden />
    </>
  )
}
