import { describe, expect, it } from 'vitest'
import { MAX_DEPTH, MAX_INPUT_CHARS, parse, position, type ErrorCode } from '../../src/lib/parser.ts'

const err = (text: string) => {
  const r = parse(text)
  if (r.ok) throw new Error('expected an error for: ' + text)
  return r.error
}

describe('parse: valid input', () => {
  it('accepts every JSON value type', () => {
    for (const text of ['{}', '[]', '"a"', '0', '-1.5e+3', 'true', 'false', 'null', '  [1, {"a": [null, "x"]}]  ', '\uFEFF{"bom": true}']) {
      expect(parse(text).ok, text).toBe(true)
    }
  })

  it('agrees with JSON.parse on what is valid', () => {
    const samples = ['{"a":1,}', '[1,]', "{'a':1}", '{a:1}', '[01]', '[1.]', '[.5]', '[+1]', '[NaN]', '"\t"', '"\\x"', '[1 2]', '{"a" 1}', '', '   ', '{"a":1} x']
    for (const text of samples) {
      let native = true
      try {
        JSON.parse(text)
      } catch {
        native = false
      }
      expect(parse(text).ok, JSON.stringify(text)).toBe(native)
    }
  })

  it('keeps number text exactly as written', () => {
    const r = parse('[1.0, 1e2, 12345678901234567890, -0]')
    if (!r.ok || r.node.kind !== 'array') throw new Error('bad parse')
    expect(r.node.items.map((n) => (n.kind === 'number' ? n.raw : ''))).toEqual(['1.0', '1e2', '12345678901234567890', '-0'])
  })

  it('decodes string escapes', () => {
    const r = parse('"a\\n\\u00e9\\"b"')
    if (!r.ok || r.node.kind !== 'string') throw new Error('bad parse')
    expect(r.node.value).toBe('a\né"b')
  })

  it('warns about duplicate keys and numbers that lose precision, with positions', () => {
    const r = parse('{\n  "a": 1,\n  "a": 12345678901234567890,\n  "b": 0.1234567890123456789\n}')
    if (!r.ok) throw new Error('bad parse')
    expect(r.warnings.map((w) => [w.code, w.detail, w.line, w.column])).toEqual([
      ['duplicateKey', 'a', 3, 3],
      ['unsafeNumber', '12345678901234567890', 3, 8],
      ['unsafeNumber', '0.1234567890123456789', 4, 8],
    ])
    expect(parse('[9007199254740991, 1.5, 1e5, 0.1]').ok && (parse('[9007199254740991, 1.5, 1e5, 0.1]') as { warnings: unknown[] }).warnings).toEqual([])
    const overflow = parse('[1e999]')
    expect(overflow.ok && overflow.warnings.length).toBe(1)
  })
})

describe('parse: error codes and positions', () => {
  const cases: [string, string, ErrorCode, number, number][] = [
    ['empty', '', 'empty', 1, 1],
    ['only spaces', '  \n ', 'empty', 2, 2],
    ['trailing comma in object', '{"a": 1,}', 'trailingComma', 1, 8],
    ['trailing comma in array', '[1, 2,\n]', 'trailingComma', 1, 6],
    ['single quotes', "{'a': 1}", 'singleQuote', 1, 2],
    ['unquoted key', '{a: 1}', 'expectedKey', 1, 2],
    ['missing colon', '{"a" 1}', 'expectedColon', 1, 6],
    ['missing comma in object', '{"a": 1 "b": 2}', 'expectedCommaOrObjectEnd', 1, 9],
    ['missing comma in array', '[1 2]', 'expectedCommaOrArrayEnd', 1, 4],
    ['unterminated string', '{"a": "oops\n}', 'unterminatedString', 1, 7],
    ['string runs to the end', '"abc', 'unterminatedString', 1, 1],
    ['bad escape', '"a\\qb"', 'badEscape', 1, 3],
    ['bad unicode escape', '"\\u12G4"', 'badEscape', 1, 2],
    ['control character in string', '"a\tb"', 'controlChar', 1, 3],
    ['leading zero', '[012]', 'leadingZero', 1, 2],
    ['lone minus', '[-]', 'badNumber', 1, 3],
    ['dot without digits', '[1.]', 'badNumber', 1, 3],
    ['exponent without digits', '[1e]', 'badNumber', 1, 3],
    ['NaN', '[NaN]', 'specialNumber', 1, 2],
    ['negative infinity', '[-Infinity]', 'specialNumber', 1, 2],
    ['bad literal', '[tru]', 'badLiteral', 1, 2],
    ['literal with a typo suffix', '[nullx]', 'badLiteral', 1, 2],
    ['comment', '[1, // two\n 2]', 'comment', 1, 5],
    ['comment after a value', '{"a": 1 /* x */}', 'comment', 1, 9],
    ['unexpected character', '[1, @]', 'unexpectedChar', 1, 5],
    ['extra content', '{"a":1} x', 'extraContent', 1, 9],
    ['two documents', '{}\n{}', 'extraContent', 2, 1],
    ['object cut off', '{"a": 1', 'unexpectedEnd', 1, 8],
    ['array cut off', '[1,', 'unexpectedEnd', 1, 4],
    ['value missing', '{"a":', 'unexpectedEnd', 1, 6],
  ]
  for (const [name, text, code, line, column] of cases) {
    it(name, () => {
      const e = err(text)
      expect([e.code, e.line, e.column]).toEqual([code, line, column])
    })
  }

  it('reports the offending character', () => {
    expect(err('[1, @]').char).toBe('@')
    expect(err('{"a":1} x').char).toBe('x')
  })

  it('rejects inputs over the size limit without parsing them', () => {
    expect(err('['.repeat(MAX_INPUT_CHARS + 1)).code).toBe('tooLarge')
  })

  it('rejects nesting deeper than the limit instead of overflowing the stack', () => {
    expect(err('['.repeat(MAX_DEPTH + 5)).code).toBe('tooDeep')
    expect(parse('['.repeat(100) + ']'.repeat(100)).ok).toBe(true)
  })

  it('computes line and column with CRLF line breaks', () => {
    expect(position('ab\r\ncd', 5)).toEqual({ line: 2, column: 2 })
    expect(position('abc', 0)).toEqual({ line: 1, column: 1 })
  })
})
