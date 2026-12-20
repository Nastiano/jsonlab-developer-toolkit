import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import { countNodes } from '../lib/print.ts'
import { errorText, useI18n, warningText } from '../lib/i18n.ts'
import type { ParseResult } from '../lib/parser.ts'
import { buttonClass } from './Modal.tsx'

/** Says whether the text is valid, where it breaks if not, and what to watch out for. */
export function ParseStatus({ result, chars, onGoTo, quietEmpty = false }: { result: ParseResult; chars: number; onGoTo?: (line: number, column: number) => void; quietEmpty?: boolean }) {
  const { m } = useI18n()
  const go = (line: number, column: number, children: string) =>
    onGoTo ? (
      <button type="button" className={`${buttonClass} min-h-8 px-2 text-xs`} onClick={() => onGoTo(line, column)} aria-label={m.status.goTo(m.at(line, column))}>
        {children}
      </button>
    ) : (
      <span className="mono text-xs">{children}</span>
    )

  if (!result.ok) {
    const { error } = result
    if (error.code === 'empty' && quietEmpty) return <p className="text-sm text-muted" data-testid="status" data-state="empty">{errorText(m, error)}</p>
    return (
      <div className="grid gap-2 rounded-lg border border-bad p-3 text-sm" data-testid="status" data-state="invalid" role="alert">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-bad">
          <CircleAlert size={16} aria-hidden="true" />
          {error.code === 'empty' ? errorText(m, error) : m.status.invalid}
        </p>
        {error.code !== 'empty' && (
          <p className="flex flex-wrap items-center gap-2">
            {error.code !== 'tooLarge' && go(error.line, error.column, m.at(error.line, error.column))}
            <span>{errorText(m, error)}</span>
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-2 text-sm" data-testid="status" data-state="valid">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-2 font-semibold text-ok">
          <CircleCheck size={16} aria-hidden="true" />
          {m.status.valid}
        </span>
        <span className="text-muted">{m.status.size(chars)} · {m.status.nodes(countNodes(result.node))}</span>
      </p>
      {result.warnings.length > 0 && (
        <ul className="grid gap-1.5" data-testid="warnings">
          {result.warnings.slice(0, 20).map((w) => (
            <li key={`${w.code}-${w.offset}`} className="flex flex-wrap items-center gap-2 text-warn">
              <TriangleAlert size={16} aria-hidden="true" className="shrink-0" />
              {go(w.line, w.column, m.at(w.line, w.column))}
              <span>{warningText(m, w)}</span>
            </li>
          ))}
          {result.warnings.length > 20 && <li className="text-muted">+{result.warnings.length - 20}</li>}
        </ul>
      )}
    </div>
  )
}
