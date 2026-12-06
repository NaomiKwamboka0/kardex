import { useMemo, useState } from "react"
import { Check, ChevronRight, Mic, Plus, Search, TriangleAlert } from "lucide-react"
import { NO_ALLERGIES, handover, shiftAt, shiftSummary } from "@/lib/kardex"
import { firstName, href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

const hello = (now: string) => {
  const h = Number(now.slice(11, 13))
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

/** Home: who still needs a note, and one big button to talk a note through. */
export function Ward() {
  const { data, now, me } = useApp()
  const cur = shiftAt(now)
  const sum = shiftSummary(data.patients, data.notes, now)
  const [ward, setWard] = useState("All")
  const [q, setQ] = useState("")

  const cards = useMemo(() => {
    const t = q.trim().toLowerCase()
    return handover(data.patients, data.notes, now)
      .filter((c) => ward === "All" || c.patient.Ward === ward)
      .filter((c) => !t || [c.patient["Patient name"], c.patient["Patient ID"], c.patient.Bed, c.patient.Diagnosis].join(" ").toLowerCase().includes(t))
      // still to do first, then by bed
      .sort((a, b) => Number(a.doneThisShift) - Number(b.doneThisShift) || a.patient.Bed.localeCompare(b.patient.Bed, "en", { numeric: true }))
  }, [data, now, ward, q])

  return (
    <div className="grid gap-5">
      <section aria-labelledby="hi-h" className="grid gap-1">
        <h1 id="hi-h" className="text-2xl font-extrabold tracking-tight">{hello(now)}, {firstName(me.name)}</h1>
        <p className="text-muted-foreground">
          {sum.admitted === 0 ? "No patients yet." : sum.left === 0 ? "Every patient has a note this shift." : `${sum.left} of ${sum.admitted} patients still need a ${cur.shift.toLowerCase()} note.`}
        </p>
      </section>

      <a href={href("talk")} className="flex items-center gap-4 rounded-2xl bg-primary p-5 text-primary-foreground shadow-md">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-foreground/15"><Mic className="size-7" aria-hidden /></span>
        <span className="grid gap-0.5">
          <span className="text-xl font-extrabold">Talk to KARDEX</span>
          <span className="text-sm opacity-85">Say the bed, answer three questions, say save.</span>
        </span>
      </a>

      {(sum.admitted > 6 || sum.wards.length > 1) && (
        <search className="grid gap-3">
          {sum.admitted > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" aria-label="Find a patient" placeholder="Name or bed" value={q} onChange={(e) => setQ(e.target.value)}
                className="h-12 pl-9" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
            </div>
          )}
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
      )}

      <section aria-labelledby="pts-h" className="grid gap-2">
        <h2 id="pts-h" className="text-sm font-semibold text-muted-foreground">Patients</h2>
        {cards.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{q || ward !== "All" ? "No patient matches that." : "No patients on the ward yet."}</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-border">
            {cards.map(({ patient: p, doneThisShift }) => (
              <li key={p["Patient ID"]}>
                <a href={href("p", p["Patient ID"])} className="flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-muted/50">
                  <span className={cn("bed-num grid size-12 shrink-0 place-items-center rounded-xl text-xl font-extrabold",
                    doneThisShift ? "bg-muted text-muted-foreground" : "bg-sun text-foreground")} aria-label={`Bed ${p.Bed}`}>{p.Bed || "–"}</span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate font-bold">{p["Patient name"]}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                      {p.Allergies && p.Allergies !== NO_ALLERGIES && <TriangleAlert className="size-4 shrink-0 text-destructive" aria-label="Has allergies" />}
                      <span className="truncate">{sum.wards.length > 1 && ward === "All" ? `${p.Ward} · ` : ""}{p.Diagnosis}</span>
                    </span>
                  </span>
                  {doneThisShift
                    ? <span className="flex items-center gap-1 text-sm font-semibold text-primary"><Check className="size-4" aria-hidden /> Done</span>
                    : <span className="text-sm font-semibold">Note due</span>}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
        <a href={href("new")} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed text-sm font-semibold text-primary">
          <Plus className="size-4" aria-hidden /> Add a patient
        </a>
      </section>
    </div>
  )
}
