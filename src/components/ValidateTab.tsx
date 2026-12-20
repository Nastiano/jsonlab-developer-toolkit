import { CircleAlert, CircleCheck, FlaskConical, TriangleAlert } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useParsed } from '../hooks/useParsed.ts'
import { useI18n } from '../lib/i18n.ts'
import { SAMPLE_DOC, SAMPLE_SCHEMA } from '../lib/samples.ts'
import type { Saved } from '../lib/storage.ts'
import type { EditorApi, Marker } from './JsonEditor.tsx'
import { LazyJsonEditor } from './LazyJsonEditor.tsx'
import { buttonClass } from './Modal.tsx'
import { ParseStatus } from './ParseStatus.tsx'

export function ValidateTab({ docs, update }: { docs: Saved; update: (patch: Partial<Saved>) => void }) {
  const { m } = useI18n()
  const data = useParsed(docs.doc)
  const schemaParsed = useParsed(docs.schema)
  const [markers, setMarkers] = useState<Marker[]>([])
  const api = useRef<EditorApi | null>(null)
  const hasSchema = docs.schema.trim() !== ''
  const schema = useMemo<unknown>(() => (schemaParsed.ok ? (JSON.parse(docs.schema.replace(/^\uFEFF/, '')) as unknown) : null), [schemaParsed, docs.schema])
  const schemaUsed = hasSchema && schemaParsed.ok

  const problems = data.ok ? markers : []

  return (
    <div className="grid gap-4">
      <p className="max-w-[70ch] text-sm text-muted">{m.validate.intro}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={() => update({ doc: SAMPLE_DOC, schema: SAMPLE_SCHEMA })}><FlaskConical size={16} aria-hidden="true" />{m.validate.schemaExample}</button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label={m.validate.data} className="grid min-w-0 content-start gap-2">
          <h3 className="text-sm font-semibold">{m.validate.data}</h3>
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <LazyJsonEditor name="main.json" value={docs.doc} onChange={(doc) => update({ doc })} label={m.validate.data} schema={schemaUsed ? schema : null} onMarkers={setMarkers} onReady={(a) => (api.current = a)} className="h-[320px] w-full" />
          </div>
        </section>
        <section aria-label={m.validate.schema} className="grid min-w-0 content-start gap-2">
          <h3 className="text-sm font-semibold">{m.validate.schema}</h3>
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <LazyJsonEditor name="schema.json" value={docs.schema} onChange={(text) => update({ schema: text })} label={m.validate.schema} className="h-[320px] w-full" />
          </div>
          {hasSchema && !schemaParsed.ok && <p className="text-sm text-bad" role="alert">{m.validate.schemaInvalid}</p>}
        </section>
      </div>

      <section aria-labelledby="result-title" className="grid gap-3 rounded-xl border border-line bg-surface p-4" data-testid="validation">
        <h3 id="result-title" className="text-sm font-semibold">{m.validate.title}</h3>
        {!data.ok ? (
          <>
            <ParseStatus result={data} chars={docs.doc.length} onGoTo={(l, c) => api.current?.reveal(l, c)} quietEmpty />
            {data.error.code !== 'empty' && <p className="text-sm text-muted">{m.validate.syntaxFirst}</p>}
          </>
        ) : problems.length === 0 ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-ok" data-testid="validation-ok">
            <CircleCheck size={16} aria-hidden="true" />
            {schemaUsed ? m.validate.ok : m.validate.okSyntax}
          </p>
        ) : (
          <div className="grid gap-2">
            <p className="text-sm font-semibold" data-testid="problem-count">{m.validate.problems(problems.length)}</p>
            <ul className="grid gap-2" data-testid="problems">
              {problems.map((p, i) => (
                <li key={`${p.line}-${p.column}-${i}`} className="flex flex-wrap items-start gap-2 text-sm">
                  <span className={`inline-flex shrink-0 items-center gap-1.5 font-semibold ${p.severity === 'error' ? 'text-bad' : 'text-warn'}`}>
                    {p.severity === 'error' ? <CircleAlert size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
                    {m.validate.severity[p.severity]}
                  </span>
                  <button type="button" className={`${buttonClass} min-h-8 px-2 text-xs`} onClick={() => api.current?.reveal(p.line, p.column)} aria-label={m.status.goTo(m.at(p.line, p.column))}>{m.at(p.line, p.column)}</button>
                  <span className="min-w-0 flex-1 break-words">{p.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!hasSchema && data.ok && <p className="text-sm text-muted">{m.validate.noSchema}</p>}
      </section>
    </div>
  )
}
