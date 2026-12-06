import { createContext, useContext } from "react"
import type { Data, Session, Settings } from "./store"

export type Ctx = {
  data: Data
  settings: Settings
  me: Session
  now: string
  go: (hash: string) => void
  reload: () => Promise<void>
  setSettings: (s: Settings) => void
  leave: () => void   // sign out
}

export const AppContext = createContext<Ctx | null>(null)

export function useApp(): Ctx {
  const c = useContext(AppContext)
  if (!c) throw new Error("useApp outside AppContext")
  return c
}

/** "#/p/KX-123/edit" → ["p", "KX-123", "edit"] */
export const routeParts = (hash: string) => hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent)
export const href = (...parts: string[]) => "#/" + parts.map(encodeURIComponent).join("/")

/** "Achieng" from "Nurse Achieng Otieno". */
export const firstName = (name: string) => name.replace(/^(nurse|sister|sr\.?|mr\.?|mrs\.?|ms\.?|dr\.?)\s+/i, "").split(" ")[0] || name
