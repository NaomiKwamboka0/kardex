import { Printer } from "lucide-react"
import { handover, shiftAt } from "@/lib/kardex"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Allergies, BedNumber, Flags, ago } from "@/components/kardex"

/** Handover: what the next nurse must do for each patient, beds without a note this shift first. */
export function Handover() {
  const { data, now } = useApp()
  const cur = shiftAt(now)
  const cards = handover(data.patients, data.notes, now)
  const missing = cards.filter((c) => !c.doneThisShift).length

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Handover</h1>
          <p className="text-sm text-muted-foreground">
            {cur.shift} shift. {missing ? `${missing} patient${missing > 1 ? "s" : ""} still without a note, shown first.` : "Every patient has a note this shift."}
          </p>
        </div>
        <button type="button" onClick={() => print()} className="flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium print:hidden">
          <Printer className="size-4" aria-hidden /> Print
        </button>
      </div>

      <ol className="grid gap-3">
        {cards.map(({ patient: p, last, doneThisShift, hoursSince }) => (
          <li key={p["Patient ID"]} className="break-inside-avoid">
            <a href={href("p", p["Patient ID"])} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-card p-4 ring-1 ring-border">
              <div className="row-span-3 grid content-start justify-items-center">
                <span className="text-[0.65rem] font-semibold text-muted-foreground">{p.Ward}</span>
                <BedNumber bed={p.Bed} className="text-4xl text-primary" />
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold">{p["Patient name"]}</span>
                <span className={cn("text-xs", doneThisShift ? "text-muted-foreground" : "font-semibold text-accent-foreground")}>
                  {doneThisShift ? "Note done" : ago(hoursSince)}
                </span>
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm text-muted-foreground">{p.Diagnosis}</span>
                <Allergies p={p} className="text-xs" />
                <Flags p={p} />
              </div>
              <div className="rounded-lg bg-primary/5 p-3">
                <p className="text-xs font-semibold text-primary">The next nurse must</p>
                <p className="mt-0.5 font-medium">{last ? last["Next nurse"] : "No instructions yet. Write her first note."}</p>
                {last && <p className="mt-1 text-xs text-muted-foreground">From {last["Written by"]}, {last.Shift} {last["Shift date"]}</p>}
              </div>
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}
