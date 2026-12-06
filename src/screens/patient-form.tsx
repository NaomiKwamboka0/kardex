import { useRef, useState, type FormEvent } from "react"
import { ArrowLeft } from "lucide-react"
import { toast } from "sonner"
import { KardexError, NO_ALLERGIES, SAFETY_FLAGS, SEXES, STATUSES, localNow, patientRow } from "@/lib/kardex"
import { add } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Field } from "@/components/kardex"

const REQUIRED: [string, string][] = [["name", "Type her full name."], ["age", "Type her age, like 27 or 3 months."], ["sex", "Choose female or male."],
  ["ward", "Type the ward."], ["diagnosis", "Type the diagnosis."], ["allergies", `Type her allergies, or press "None known".`]]

export function PatientForm({ id }: { id?: string }) {
  const { data, settings, go, reload } = useApp()
  const p = id ? data.patients.find((x) => x["Patient ID"] === id) : undefined
  const form = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [allergies, setAllergies] = useState(p?.Allergies ?? "")
  const flags = new Set(String(p?.["Safety flags"] || "").split(", "))
  const wards = [...new Set(data.patients.map((x) => x.Ward))].sort()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = e.currentTarget
    const fd = new FormData(f)
    const b: Record<string, unknown> = Object.fromEntries(fd)
    b.flags = fd.getAll("flags")
    // check the required fields here first, so each gets its own message and the first one gets focus
    const errs = Object.fromEntries(REQUIRED.filter(([k]) => !String(b[k] ?? "").trim()).map(([k, m]) => [k, m]))
    setErrors(errs)
    const first = Object.keys(errs)[0]
    if (first) { (f.elements.namedItem(first) as HTMLElement | null)?.focus(); return }
    if (id) b.patient_id = id
    setSaving(true)
    try {
      const row = patientRow(b, settings.nurse, localNow(), data.patients)
      const { queued } = await add("patients", row)
      await reload()
      toast.success(id ? "Card updated" : `Added. Patient ID ${row["Patient ID"]}`, { description: queued ? "Saved on this phone. It will go to the sheet when you're back online." : undefined })
      go(href("p", row["Patient ID"]))
    } catch (x) {
      toast.error(x instanceof KardexError ? x.message : "Couldn't save the card. Try again.")
      setSaving(false)
    }
  }

  const clear = (k: string) => errors[k] && setErrors(({ [k]: _, ...rest }) => rest)

  return (
    <div className="grid gap-5">
      <a href={id ? href("p", id) : href()} className="flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="size-4" aria-hidden /> Back</a>
      <h1 id="pf-h" className="text-2xl font-extrabold tracking-tight">{id ? `Update ${p?.["Patient name"] ?? "card"}` : "Add a patient"}</h1>
      <form ref={form} onSubmit={submit} noValidate aria-labelledby="pf-h" className="grid gap-4" onInput={(e) => clear((e.target as HTMLInputElement).name)}>
        <Field label="Full name" required error={errors.name}>
          {(a) => <Input {...a} name="name" defaultValue={p?.["Patient name"]} autoComplete="off" autoCapitalize="words" className="h-12" enterKeyHint="next" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Age" required error={errors.age}>
            {(a) => <Input {...a} name="age" defaultValue={p?.Age} inputMode="text" placeholder="27" className="h-12" />}
          </Field>
          <Field label="Sex" required error={errors.sex}>
            {(a) => (
              <NativeSelect {...a} name="sex" defaultValue={p?.Sex ?? ""} className="w-full [&_select]:h-12">
                <NativeSelectOption value="" disabled>Choose</NativeSelectOption>
                {SEXES.map((s) => <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>)}
              </NativeSelect>
            )}
          </Field>
          <Field label="Ward" required error={errors.ward}>
            {(a) => <Input {...a} name="ward" defaultValue={p?.Ward ?? (wards.length === 1 ? wards[0] : "")} list="wards" className="h-12" />}
          </Field>
          <Field label="Bed">
            {(a) => <Input {...a} name="bed" defaultValue={p?.Bed} inputMode="numeric" className="h-12" />}
          </Field>
        </div>
        <datalist id="wards">{wards.map((w) => <option key={w} value={w} />)}</datalist>
        <Field label="IP number" help="From the admission book, if she has one.">
          {(a) => <Input {...a} name="ip" defaultValue={p?.["IP No."]} autoCorrect="off" autoCapitalize="characters" spellCheck={false} className="h-12" />}
        </Field>
        <Field label="Diagnosis" required error={errors.diagnosis}>
          {(a) => <Input {...a} name="diagnosis" defaultValue={p?.Diagnosis} className="h-12" />}
        </Field>
        <Field label="Allergies" required error={errors.allergies} help="Never leave this empty.">
          {(a) => (
            <div className="flex gap-2">
              <Input {...a} name="allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="Penicillin (rash)" className="h-12 flex-1" />
              <Button type="button" variant="outline" className="h-12" onClick={() => { setAllergies(NO_ALLERGIES); clear("allergies") }}>None known</Button>
            </div>
          )}
        </Field>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">Safety</legend>
          <div className="flex flex-wrap gap-2">
            {SAFETY_FLAGS.map((f) => (
              <label key={f} className="flex min-h-11 items-center gap-2 rounded-full border bg-card px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-semibold">
                <input type="checkbox" name="flags" value={f} defaultChecked={flags.has(f)} className="size-4 accent-[var(--primary)]" />{f}
              </label>
            ))}
          </div>
        </fieldset>
        {id && (
          <Field label="Status" help="Discharged, transferred or died patients leave the ward board. Their notes stay.">
            {(a) => (
              <NativeSelect {...a} name="status" defaultValue={p?.Status} className="w-full [&_select]:h-12">
                {STATUSES.map((s) => <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>)}
              </NativeSelect>
            )}
          </Field>
        )}
        <Button type="submit" disabled={saving} className={cn("mt-2 h-12 text-base")}>{saving ? "Saving…" : id ? "Save card" : "Add patient"}</Button>
      </form>
    </div>
  )
}
