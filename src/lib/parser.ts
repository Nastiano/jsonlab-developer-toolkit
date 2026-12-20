/**
 * A strict JSON parser that keeps what JSON.parse throws away: exact error positions,
 * the original text of numbers, key order and duplicate keys. Formatting, sorting and
 * comparing all work on this tree, so they never change a value they do not have to.
 */

export type Path = (string | number)[]

export type JsonNode =
  | { kind: 'object'; entries: Entry[]; offset: number }
  | { kind: 'array'; items: JsonNode[]; offset: number }
  | { kind: 'string'; value: string; offset: number }
  | { kind: 'number'; raw: string; offset: number }
  | { kind: 'boolean'; value: boolean; offset: number }
  | { kind: 'null'; offset: number }

export interface Entry {
  key: string
  keyOffset: number
  value: JsonNode
}

export type ErrorCode =
  | 'empty'
  | 'tooLarge'
  | 'tooDeep'
  | 'unexpectedEnd'
  | 'unexpectedChar'
  | 'expectedKey'
  | 'expectedColon'
  | 'expectedCommaOrObjectEnd'
  | 'expectedCommaOrArrayEnd'
  | 'trailingComma'
  | 'singleQuote'
  | 'comment'
  | 'unterminatedString'
  | 'badEscape'
  | 'controlChar'
  | 'leadingZero'
  | 'badNumber'
  | 'specialNumber'
  | 'badLiteral'
  | 'extraContent'

export interface ParseError {
  code: ErrorCode
  offset: number
  line: number
  column: number
  /** The offending character, when there is one. */
  char?: string
}

export interface ParseWarning {
  code: 'duplicateKey' | 'unsafeNumber'
  offset: number
  line: number
  column: number
  /** The key or the number as written. */
  detail: string
}

export type ParseResult = { ok: true; node: JsonNode; warnings: ParseWarning[] } | { ok: false; error: ParseError }

export const MAX_INPUT_CHARS = 2_000_000
export const MAX_DEPTH = 512

/** 1-based line and column of an offset (UTF-16 units, like the editor's model). */
export function position(text: string, offset: number): { line: number; column: number } {
  let line = 1
  let last = -1
  for (let i = text.indexOf('\n'); i !== -1 && i < offset; i = text.indexOf('\n', i + 1)) {
    line += 1
    last = i
  }
  return { line, column: offset - last }
}

class Failure extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly offset: number,
    readonly char?: string,
  ) {
    super(code)
  }
}

const NUMBER = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y
const SPECIAL = /^(NaN|-?Infinity)/
const HEX = /^[0-9a-fA-F]{4}$/

function unsafe(raw: string): boolean {
  const n = Number(raw)
  if (!Number.isFinite(n)) return true
  if (/^-?\d+$/.test(raw)) return !Number.isSafeInteger(n)
  const digits = raw.replace(/^-/, '').replace(/[eE].*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '')
  return digits.length > 17
}

export function parse(text: string): ParseResult {
  if (text.length > MAX_INPUT_CHARS) return { ok: false, error: { code: 'tooLarge', offset: 0, line: 1, column: 1 } }
  const s = text
  const n = s.length
  let i = s.charCodeAt(0) === 0xfeff ? 1 : 0
  const warnings: ParseWarning[] = []
  const warn = (code: ParseWarning['code'], offset: number, detail: string) => warnings.push({ code, offset, detail, ...position(s, offset) })
  const ws = () => {
    while (i < n && (s[i] === ' ' || s[i] === '\t' || s[i] === '\n' || s[i] === '\r')) i++
  }
  const at = (code: ErrorCode, offset = i) => new Failure(code, offset, offset < n ? s[offset] : undefined)

  function string(): string {
    const start = i
    i++
    for (;;) {
      if (i >= n) throw at('unterminatedString', start)
      const c = s.charCodeAt(i)
      if (c === 0x22) break
      if (c === 0x5c) {
        const next = s[i + 1]
        if (next === 'u') {
          if (!HEX.test(s.slice(i + 2, i + 6))) throw at('badEscape', i)
          i += 6
          continue
        }
        if (next === undefined || !'"\\/bfnrt'.includes(next)) throw at('badEscape', i)
        i += 2
        continue
      }
      if (c < 0x20) throw at(c === 0x0a ? 'unterminatedString' : 'controlChar', c === 0x0a ? start : i)
      i++
    }
    i++
    return JSON.parse(s.slice(start, i)) as string
  }

  function number(): JsonNode {
    const start = i
    if (SPECIAL.test(s.slice(i, i + 9))) throw at('specialNumber', start)
    NUMBER.lastIndex = i
    const m = NUMBER.exec(s)
    if (!m) throw at('badNumber', s[i] === '-' ? i + 1 : i)
    const raw = m[0]
    const after = i + raw.length
    if ((raw === '0' || raw === '-0') && /\d/.test(s[after] ?? '')) throw at('leadingZero', after - 1)
    if (/[.eE\w]/.test(s[after] ?? '')) throw at('badNumber', after)
    i = after
    if (unsafe(raw)) warn('unsafeNumber', start, raw)
    return { kind: 'number', raw, offset: start }
  }

  function literal(): JsonNode {
    const start = i
    for (const [word, make] of [
      ['true', (): JsonNode => ({ kind: 'boolean', value: true, offset: start })],
      ['false', (): JsonNode => ({ kind: 'boolean', value: false, offset: start })],
      ['null', (): JsonNode => ({ kind: 'null', offset: start })],
    ] as const) {
      if (s.startsWith(word, i) && !/\w/.test(s[i + word.length] ?? '')) {
        i += word.length
        return make()
      }
    }
    throw at('badLiteral', start)
  }

  function value(depth: number): JsonNode {
    if (depth > MAX_DEPTH) throw at('tooDeep')
    if (i >= n) throw at('unexpectedEnd')
    const c = s[i]
    if (c === '{') return object(depth)
    if (c === '[') return array(depth)
    if (c === '"') {
      const offset = i
      return { kind: 'string', value: string(), offset }
    }
    if (c === '-' || (c >= '0' && c <= '9')) return number()
    if (c === 't' || c === 'f' || c === 'n') return literal()
    if (c === "'") throw at('singleQuote')
    if (c === '/') throw at('comment')
    if (c === 'N' || c === 'I') throw at('specialNumber')
    throw at('unexpectedChar')
  }

  function object(depth: number): JsonNode {
    const offset = i
    i++
    const entries: Entry[] = []
    const seen = new Set<string>()
    ws()
    if (s[i] === '}') {
      i++
      return { kind: 'object', entries, offset }
    }
    for (;;) {
      ws()
      if (i >= n) throw at('unexpectedEnd')
      if (s[i] !== '"') throw at(s[i] === "'" ? 'singleQuote' : s[i] === '/' ? 'comment' : 'expectedKey')
      const keyOffset = i
      const key = string()
      if (seen.has(key)) warn('duplicateKey', keyOffset, key)
      seen.add(key)
      ws()
      if (i >= n) throw at('unexpectedEnd')
      if (s[i] !== ':') throw at('expectedColon')
      i++
      ws()
      entries.push({ key, keyOffset, value: value(depth + 1) })
      ws()
      if (i >= n) throw at('unexpectedEnd')
      if (s[i] === ',') {
        const comma = i
        i++
        ws()
        if (s[i] === '}') throw at('trailingComma', comma)
        continue
      }
      if (s[i] === '}') {
        i++
        return { kind: 'object', entries, offset }
      }
      throw at(s[i] === '/' ? 'comment' : 'expectedCommaOrObjectEnd')
    }
  }

  function array(depth: number): JsonNode {
    const offset = i
    i++
    const items: JsonNode[] = []
    ws()
    if (s[i] === ']') {
      i++
      return { kind: 'array', items, offset }
    }
    for (;;) {
      ws()
      items.push(value(depth + 1))
      ws()
      if (i >= n) throw at('unexpectedEnd')
      if (s[i] === ',') {
        const comma = i
        i++
        ws()
        if (s[i] === ']') throw at('trailingComma', comma)
        continue
      }
      if (s[i] === ']') {
        i++
        return { kind: 'array', items, offset }
      }
      throw at(s[i] === '/' ? 'comment' : 'expectedCommaOrArrayEnd')
    }
  }

  try {
    ws()
    if (i >= n) throw at('empty', n)
    const node = value(0)
    ws()
    if (i < n) throw at('extraContent')
    return { ok: true, node, warnings }
  } catch (error) {
    if (error instanceof Failure) return { ok: false, error: { code: error.code, offset: error.offset, char: error.char, ...position(s, error.offset) } }
    throw error
  }
}
