import { useDeferredValue, useMemo } from 'react'
import { parse, type ParseResult } from '../lib/parser.ts'

/** Parses after typing settles, so a big document never blocks the keyboard. */
export function useParsed(text: string): ParseResult {
  const deferred = useDeferredValue(text)
  return useMemo(() => parse(deferred), [deferred])
}
