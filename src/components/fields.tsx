import { useId } from "react"
import type { Field } from "@/lib/kardex"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Field as FormField } from "@/components/kardex"

const chip = "flex min-h-11 items-center gap-2 rounded-full border bg-card px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-semibold"

/** One of the ward's own columns as a form control: a box, a number, one choice, several choices, or yes/no. */
export function FieldInput({ f, value, onChange, error }: { f: Field; value: string; onChange: (v: string) => void; error?: string }) {
  const name = useId()
  if (f.type === "choice" || f.type === "multi" || f.type === "yesno") {
    const options = f.type === "yesno" ? ["Yes", "No"] : f.options ?? []
    const picked = new Set(value ? value.split(", ") : [])
    const toggle = (o: string, on: boolean) => {
      if (f.type !== "multi") return onChange(on ? o : "")
      const next = options.filter((x) => (x === o ? on : picked.has(x)))
      onChange(next.join(", "))
    }
    return (
      <fieldset className="grid gap-2" aria-describedby={error ? `${name}-err` : undefined}>
        <legend className="mb-1 text-sm font-semibold">{f.label}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <label key={o} className={chip}>
              <input type={f.type === "multi" ? "checkbox" : "radio"} name={name} value={o} checked={picked.has(o)}
                onChange={(e) => toggle(o, e.target.checked)} onClick={(e) => { if (f.type !== "multi" && picked.has(o)) { e.preventDefault(); toggle(o, false) } }}
                className="size-4 accent-[var(--primary)]" />{o}
            </label>
          ))}
        </div>
        {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
        {error && <p id={`${name}-err`} className="text-xs font-medium text-destructive">{error}</p>}
      </fieldset>
    )
  }
  return (
    <FormField label={f.label} help={f.hint} error={error}>
      {(a) => (
        <Input {...a} value={value} onChange={(e) => onChange(e.target.value)} className={cn("h-12", f.type === "number" && "tabular")}
          inputMode={f.type === "number" ? "decimal" : "text"} autoComplete="off" />
      )}
    </FormField>
  )
}

/** The ward's own columns that have a value, as label and value pairs. */
export function FieldValues({ fields, row, className }: { fields: Field[]; row: Record<string, string>; className?: string }) {
  const filled = fields.filter((f) => f.label !== "Safety flags" && row[f.label])
  if (!filled.length) return null
  return (
    <dl className={cn("grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm", className)}>
      {filled.map((f) => (
        <div key={f.label} className="contents">
          <dt className="text-muted-foreground">{f.label}</dt>
          <dd className="font-medium">{row[f.label]}</dd>
        </div>
      ))}
    </dl>
  )
}
