import { useId, useState, type KeyboardEvent } from 'react'
import { CompareTab } from './components/CompareTab.tsx'
import { EditorTab } from './components/EditorTab.tsx'
import { FrameBar } from './components/FrameBar.tsx'
import { ThemeToggle } from './components/ThemeToggle.tsx'
import { TreeTab } from './components/TreeTab.tsx'
import { ValidateTab } from './components/ValidateTab.tsx'
import { useDocs } from './hooks/useDocs.ts'
import { useI18n } from './lib/i18n.ts'
import type { Tab } from './lib/storage.ts'

const TABS: Tab[] = ['editor', 'validate', 'compare', 'tree']

export function App() {
  const { m } = useI18n()
  const { docs, update, saveFailed } = useDocs()
  const [tab, setTab] = useState<Tab>('editor')
  const id = useId()

  function onKeyDown(event: KeyboardEvent) {
    const index = TABS.indexOf(tab)
    const next = event.key === 'ArrowRight' ? (index + 1) % TABS.length : event.key === 'ArrowLeft' ? (index + TABS.length - 1) % TABS.length : event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    setTab(TABS[next])
    document.getElementById(`${id}-tab-${TABS[next]}`)?.focus()
  }

  return (
    <>
      <FrameBar />
      <div className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-5 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{m.title}</h1>
            <p className="mt-1 max-w-[60ch] text-muted">{m.tagline}</p>
          </div>
          <ThemeToggle />
        </header>

        {saveFailed ? (
          <p className="rounded-lg border border-bad px-3 py-2 text-sm text-bad" role="alert">{m.storageFailed}</p>
        ) : (
          <p className="text-sm text-muted">{m.storageNote}</p>
        )}

        <div role="tablist" aria-label={m.tabs.label} className="flex flex-wrap gap-1 border-b border-line">
          {TABS.map((key) => (
            <button
              key={key}
              id={`${id}-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-controls={`${id}-panel`}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => setTab(key)}
              onKeyDown={onKeyDown}
              className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-semibold ${tab === key ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}
            >
              {m.tabs[key]}
            </button>
          ))}
        </div>

        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="min-w-0">
          {tab === 'editor' && <EditorTab docs={docs} update={update} />}
          {tab === 'validate' && <ValidateTab docs={docs} update={update} />}
          {tab === 'compare' && <CompareTab docs={docs} update={update} />}
          {tab === 'tree' && <TreeTab docs={docs} />}
        </div>
      </div>
    </>
  )
}
