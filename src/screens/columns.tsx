import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { toast } from "sonner"
import { LEGACY_SETUP, WARD_KINDS, type WardKind, type WardSetup } from "@/lib/setup"
import { pushSetup } from "@/lib/store"
import { href, useApp } from "@/lib/app"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/kardex"
import { ColumnPicker, columnsProblem } from "@/components/column-picker"

/** Change the ward's columns later. In sheet mode the change goes to the sheet, so every nurse gets it. */
export function ColumnsPage() {
  const { settings, setSettings, go } = useApp()
  const [s, setS] = useState<WardSetup>(settings.setup ?? LEGACY_SETUP)
  const [tab, setTab] = useState<"patient" | "note">("patient")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function save() {
    const p = columnsProblem("patient", s.patient) || columnsProblem("note", s.note)
    if (p) { setError(p); return }
    setBusy(true)
    try {
      if (settings.mode === "sheet") await pushSetup(settings.url, settings.secret, s)
      setSettings({ ...settings, setup: s })
      toast.success(settings.mode === "sheet" ? "Columns saved for the whole ward" : "Columns saved")
      go(href("settings"))
    } catch (x) {
      setError(`The sheet didn't take the change, so nothing changed: ${(x as Error).message}`)
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <a href={href("settings")} className="flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="size-4" aria-hidden /> Settings</a>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Ward columns</h1>
        <p className="text-sm text-muted-foreground">
          {settings.mode === "sheet" ? "Changes reach every nurse on the ward. A column you remove stays in the sheet with its old data." : "These columns are on this phone."}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ward name">
          {(a) => <Input {...a} value={s.ward} onChange={(e) => setS({ ...s, ward: e.target.value })} className="h-12" />}
        </Field>
        <Field label="Kind of ward">
          {(a) => (
            <select {...a} value={s.kind} onChange={(e) => setS({ ...s, kind: e.target.value as WardKind })} className="h-12 rounded-md border bg-background px-2">
              {WARD_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div role="tablist" aria-label="Columns for" className="grid grid-cols-2 rounded-xl bg-muted p-1">
        {([["patient", `Patient card (${s.patient.length})`], ["note", `Shift note (${s.note.length})`]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("min-h-11 rounded-lg text-sm font-semibold", tab === k ? "bg-background shadow-sm" : "text-muted-foreground")}>{l}</button>
        ))}
      </div>
      <div role="tabpanel">
        <ColumnPicker key={tab} kind={tab} ward={s.kind} value={s[tab]} lang={settings.lang} onChange={(f) => { setS({ ...s, [tab]: f }); setError("") }} />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="button" onClick={save} disabled={busy} className="h-12 text-base">{busy ? "Saving…" : "Save columns"}</Button>
    </div>
  )
}
