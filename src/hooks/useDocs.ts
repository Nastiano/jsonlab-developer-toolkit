import { useCallback, useEffect, useRef, useState } from 'react'
import { emptySaved, load, save, type Saved } from '../lib/storage.ts'
import { reportSave, useSaveFailed } from '../lib/saveStatus.ts'

/** The four texts and the indentation, restored from and saved to localStorage. */
export function useDocs() {
  const [docs, setDocs] = useState<Saved>(() => {
    try {
      return load(window.localStorage)
    } catch {
      return emptySaved()
    }
  })
  const latest = useRef(docs)
  useEffect(() => {
    latest.current = docs
  }, [docs])

  const flush = useCallback((data: Saved) => {
    try {
      reportSave(save(window.localStorage, data))
    } catch {
      reportSave(false)
    }
  }, [])

  // Saving on every keystroke would rewrite megabytes; wait for a pause, and always save on the way out.
  useEffect(() => {
    const id = setTimeout(() => flush(docs), 400)
    return () => clearTimeout(id)
  }, [docs, flush])

  useEffect(() => {
    const onHide = () => flush(latest.current)
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onHide)
      flush(latest.current)
    }
  }, [flush])

  const update = useCallback((patch: Partial<Saved>) => setDocs((d) => ({ ...d, ...patch })), [])
  return { docs, update, saveFailed: useSaveFailed() }
}
