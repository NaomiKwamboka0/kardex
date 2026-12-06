import { useMemo, useState } from "react"
import { Plus, Search } from "lucide-react"
import { handover, shiftAt, shiftSummary } from "@/lib/kardex"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Allergies, BedNumber } from "@/components/kardex"
import { AllDone, BedIcon, EmptyWard, ShiftDial } from "@/components/art"

/** The ward board: one tile per bed. Amber tiles still need a note this shift. */
export function Ward() {
  const { data, now } = useApp()
  const cur = shiftAt(now)
  const sum = shiftSummary(data.patients, data.notes, now)
  const [ward, setWard] = useState("All")
  const [q, setQ] = useState("")

  const cards = useMemo(() => {
    const t = q.trim().toLowerCase()
    return handover(data.patients, data.notes, now)
      .filter((c) => ward === "All" || c.patient.Ward === ward)
      .filter((c) => !t || [c.patient["Patient name"], c.patient["Patient ID"], c.patient.Bed, c.patient.Diagnosis].join(" ").toLowerCase().includes(t))
      .sort((a, b) => a.patient.Ward.localeCompare(b.patient.Ward) || a.patient.Bed.localeCompare(b.patient.Bed, "en", { numeric: true }))
  }, [data, now, ward, q])

  return (
    <div className="grid gap-5">
      <section aria-labelledby="shift-h" className="sky flex items-center gap-4 rounded-3xl p-4 shadow-xl" data-spot>
        <ShiftDial now={now} shift={cur.shift} />
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex items-start gap-2">
            {sum.left === 0 && sum.admitted > 0 && <AllDone className="-mt-1 shrink-0" />}
            <h1 id="shift-h" className="text-xl leading-tight font-extrabold tracking-tight text-balance">
              {sum.left === 0 && sum.admitted > 0 ? "Every patient has a note" : `${sum.left} of ${sum.admitted} patients need a note`}
            </h1>
          </div>
          <p className="text-sm opacity-75">{new Date(cur.date + "T12:00").toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" })}</p>
          <div className="flex gap-1" role="progressbar" aria-label="Notes done this shift" aria-valuemin={0} aria-valuemax={sum.admitted} aria-valuenow={sum.done}>
            {Array.from({ length: sum.admitted }, (_, i) => (
              <span key={i} className={cn("h-2.5 flex-1 rounded-full transition-colors", i < sum.done ? "bg-[#F4B63F]" : "bg-white/20")} />
            ))}
          </div>
        </div>
      </section>

      <search className="grid gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Find a patient" placeholder="Name, bed or Patient ID" value={q} onChange={(e) => setQ(e.target.value)}
            className="h-12 pl-9" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
        </div>
        {sum.wards.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Ward">
            {["All", ...sum.wards].map((w) => (
              <button key={w} type="button" onClick={() => setWard(w)} aria-pressed={ward === w}
                className={cn("min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium", ward === w ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
                {w}
              </button>
            ))}
          </div>
        )}
      </search>

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <EmptyWard className="mb-3" />
          <p className="font-semibold">{q || ward !== "All" ? "No patient matches that." : "No patients on the ward yet."}</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a patient to start her kardex.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Beds">
          {cards.map(({ patient: p, doneThisShift }, i) => (
            <li key={p["Patient ID"]} className="slide-in" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
              <a href={href("p", p["Patient ID"])} data-spot data-tilt
                className={cn("flex h-full flex-col gap-2 rounded-2xl border-2 p-3",
                  doneThisShift ? "border-transparent bg-card hover:border-primary/40" : "border-sun bg-accent/60 hover:border-sun")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[0.7rem] font-semibold text-muted-foreground">{p.Ward}</span>
                  <BedIcon lit={!doneThisShift} className={cn("h-5 w-7 shrink-0", doneThisShift ? "text-primary/60" : "text-primary")} />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <BedNumber bed={p.Bed} className="text-5xl text-primary" />
                  <span className={cn("rounded-full px-2 py-0.5 text-[0.7rem] font-bold whitespace-nowrap", doneThisShift ? "bg-primary/10 text-primary" : "bg-sun text-foreground")}>
                    {doneThisShift ? "Done" : "Note due"}
                  </span>
                </div>
                <div className="grid gap-0.5">
                  <span className="leading-tight font-bold">{p["Patient name"]}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{p.Diagnosis}</span>
                </div>
                <Allergies p={p} className="mt-auto text-xs" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <a href={href("new")} className="fixed right-4 bottom-20 z-10 flex min-h-14 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground shadow-lg"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <Plus className="size-5" aria-hidden /> Add patient
      </a>
    </div>
  )
}
