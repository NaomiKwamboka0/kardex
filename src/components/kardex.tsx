import { useId, type ReactNode } from "react"
import { TriangleAlert } from "lucide-react"
import { NO_ALLERGIES, type Row } from "@/lib/kardex"
import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"

/** A labelled form field. The label sits above the control, help and errors are linked with aria-describedby. */
export function Field({ label, required, help, error, children, className }: {
  label: string; required?: boolean; help?: string; error?: string
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean; required?: boolean }) => ReactNode
  className?: string
}) {
  const id = useId()
  const helpId = help ? `${id}-help` : undefined
  const errId = error ? `${id}-err` : undefined
  const describedBy = [helpId, errId].filter(Boolean).join(" ") || undefined
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}{required && <span className="text-destructive" aria-hidden> *</span>}
      </Label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, required })}
      {help && <p id={helpId} className="text-xs text-muted-foreground">{help}</p>}
      {error && <p id={errId} className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  )
}

/** Allergies, shown loud unless there are none. */
export function Allergies({ p, className }: { p: Row; className?: string }) {
  const none = p.Allergies === NO_ALLERGIES
  return (
    <p className={cn("flex items-start gap-1.5 text-sm", none ? "text-muted-foreground" : "font-semibold text-destructive", className)}>
      {!none && <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>{none ? "No known allergies" : `Allergic: ${p.Allergies}`}</span>
    </p>
  )
}

export function Flags({ p }: { p: Row }) {
  const flags = String(p["Safety flags"] || "").split(", ").filter(Boolean)
  if (!flags.length) return null
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Safety">
      {flags.map((f) => <li key={f} className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">{f}</li>)}
    </ul>
  )
}

/** "Bed 12" as the ward board shows it: the number is the thing nurses look for. */
export function BedNumber({ bed, className }: { bed?: string; className?: string }) {
  return (
    bed
      ? <span className={cn("bed-num font-extrabold", className)} aria-label={`Bed ${bed}`}>{bed}</span>
      : <span className={cn("text-sm font-semibold opacity-70", className, "text-sm")}>No bed</span>
  )
}

export function ago(h?: number): string {
  if (h === undefined) return "No notes yet"
  if (h < 1) return "Last note under an hour ago"
  if (h < 24) return `Last note ${h} h ago`
  const d = Math.round(h / 24)
  return `Last note ${d} day${d > 1 ? "s" : ""} ago`
}
