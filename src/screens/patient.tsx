import { ArrowLeft, Keyboard, Mic, Pencil } from "lucide-react"
import { QUESTIONS, notesFor, shiftAt } from "@/lib/kardex"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Allergies, BedNumber, Flags } from "@/components/kardex"

export function PatientPage({ id }: { id: string }) {
  const { data, now } = useApp()
  const p = data.patients.find((x) => x["Patient ID"] === id)
  if (!p) {
    return (
      <div className="grid gap-3">
        <p className="font-semibold">There is no patient {id} on this ward.</p>
        <a className="text-primary underline" href={href()}>Back to the ward</a>
      </div>
    )
  }
  const notes = notesFor(id, data.notes)
  const cur = shiftAt(now)
  const done = notes.some((n) => !n.corrected && n["Shift date"] === cur.date && n.Shift === cur.shift)
  const admitted = p.Status === "Admitted"

  return (
    <div className="grid gap-6">
      <a href={href()} className="flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="size-4" aria-hidden /> Ward</a>

      <section aria-labelledby="pt-name" className="grid gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border">
        <div className="flex items-start gap-4">
          <div className="grid justify-items-center rounded-xl bg-primary px-3 py-2 text-primary-foreground">
            <span className="text-[0.65rem] font-semibold opacity-80">Bed</span>
            <BedNumber bed={p.Bed} className="text-4xl" />
          </div>
          <div className="grid min-w-0 gap-0.5">
            <h1 id="pt-name" className="text-2xl leading-tight font-extrabold tracking-tight">{p["Patient name"]}</h1>
            <p className="text-sm text-muted-foreground">
              {p.Age}, {p.Sex}. {p.Ward}{p["IP No."] ? `, IP ${p["IP No."]}` : ""}
            </p>
            <p className="tabular text-xs text-muted-foreground">{p["Patient ID"]}</p>
          </div>
        </div>
        <p><span className="font-semibold">Diagnosis:</span> {p.Diagnosis}</p>
        <Allergies p={p} />
        <Flags p={p} />
        {!admitted && <p className="rounded-lg bg-muted p-2 text-sm font-medium">{p.Status}</p>}
        {admitted && (
          <div className="mt-1 grid gap-2">
            <p className="text-sm font-semibold">{done ? "She has a note this shift. Add another:" : "Write her shift note:"}</p>
            <div className="grid grid-cols-2 gap-2">
              <a href={href("talk", id)} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-lg font-bold text-primary-foreground">
                <Mic className="size-5" aria-hidden /> Talk
              </a>
              <a href={href("note", id)} className="flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-primary px-3 text-lg font-bold text-primary">
                <Keyboard className="size-5" aria-hidden /> Type
              </a>
            </div>
          </div>
        )}
        <a href={href("p", id, "edit")} className="flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-2 hover:underline">
          <Pencil className="size-3.5" aria-hidden /> Update her card
        </a>
      </section>

      <section aria-labelledby="notes-h" className="grid gap-3">
        <h2 id="notes-h" className="text-lg font-bold">Shift notes</h2>
        {notes.length === 0 && <p className="text-sm text-muted-foreground">No notes yet. The first one starts her kardex.</p>}
        <ol className="grid gap-3">
          {notes.map((n) => (
            <li key={n["Note ID"]} className={cn("grid gap-3 rounded-xl bg-card p-4 ring-1 ring-border", n.corrected && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{n.Shift}, {n["Shift date"]}</span>
                {n["Late entry"] === "Yes" && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">Written late</span>}
                {n.corrected && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">Corrected</span>}
                {n["Corrects note"] && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Correction</span>}
              </div>
              <dl className="grid gap-2.5">
                {QUESTIONS.map((q, i) => (
                  <div key={q.k}>
                    <dt className="text-xs font-semibold text-primary">{i + 1}. {q.q}</dt>
                    <dd className={cn("mt-0.5", n.corrected && "line-through decoration-1")}>{n[q.col]}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Signed by {n["Written by"]} at {n.Time}</span>
                {!n.corrected && admitted && (
                  <a href={href("note", id, n["Note ID"])} className="min-h-10 content-center font-semibold text-primary underline-offset-2 hover:underline">Correct this note</a>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
