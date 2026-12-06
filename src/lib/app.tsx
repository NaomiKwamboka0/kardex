import { createContext, useContext } from "react"
import type { Data, Settings } from "./store"

export type Ctx = {
  data: Data
  settings: Settings
  now: string
  go: (hash: string) => void
  reload: () => Promise<void>
  setSettings: (s: Settings) => void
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
