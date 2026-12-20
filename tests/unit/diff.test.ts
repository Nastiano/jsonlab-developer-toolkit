import { describe, expect, it } from 'vitest'
import { diff, summarize } from '../../src/lib/diff.ts'
import { parse } from '../../src/lib/parser.ts'
import { ancestors, pathKey, search } from '../../src/lib/search.ts'
import { pathToString } from '../../src/lib/print.ts'

const node = (text: string) => {
  const r = parse(text)
  if (!r.ok) throw new Error('bad fixture')
  return r.node
}
const changes = (a: string, b: string) => diff(node(a), node(b)).map((c) => `${c.kind} ${pathToString(c.path)}${c.before !== undefined ? ` ${c.before}` : ''}${c.after !== undefined ? ` → ${c.after}` : ''}`)

describe('diff', () => {
  it('finds nothing when only the formatting and the key order differ', () => {
    expect(changes('{"a":1,"b":[1,2],"c":{"x":true}}', '{\n  "c": {"x": true},\n  "b": [1, 2],\n  "a": 1\n}')).toEqual([])
  })

  it('reports added, removed and changed values with their paths', () => {
    expect(changes('{"a":1,"b":"x","c":{"d":1}}', '{"a":2,"c":{"d":1,"e":null},"f":[]}')).toEqual([
      'changed $.a 1 → 2',
      'removed $.b "x"',
      'added $.c.e → null',
      'added $.f → []',
    ])
  })

  it('compares arrays by position', () => {
    expect(changes('[1,2,3]', '[1,9]')).toEqual(['changed $[1] 2 → 9', 'removed $[2] 3'])
    expect(changes('[]', '[{"a":1}]')).toEqual(['added $[0] → {…}'])
  })

  it('flags a change of type', () => {
    const [c] = diff(node('{"a":1}'), node('{"a":"1"}'))
    expect(c).toMatchObject({ kind: 'changed', typeChanged: true, before: '1', after: '"1"' })
    expect(diff(node('{"a":[]}'), node('{"a":{}}'))[0].typeChanged).toBe(true)
  })

  it('treats equal numbers written differently as equal, but never rounds big integers together', () => {
    expect(changes('[1, 1.0, 1e2]', '[1.00, 1, 100]')).toEqual([])
    expect(changes('[12345678901234567890]', '[12345678901234567891]')).toEqual(['changed $[0] 12345678901234567890 → 12345678901234567891'])
  })

  it('compares the root value itself', () => {
    expect(changes('1', '2')).toEqual(['changed $ 1 → 2'])
    expect(changes('"a"', '"a"')).toEqual([])
    expect(changes('null', 'null')).toEqual([])
    expect(changes('true', 'false')).toEqual(['changed $ true → false'])
  })

  it('uses the last value of a duplicate key, like JSON.parse', () => {
    expect(changes('{"a":1,"a":2}', '{"a":2}')).toEqual([])
  })

  it('summarizes by kind', () => {
    expect(summarize(diff(node('{"a":1,"b":2}'), node('{"a":9,"c":3}')))).toEqual({ added: 1, removed: 1, changed: 1 })
  })
})

describe('search', () => {
  const doc = node('{"user":{"name":"Ada","tags":["math","code"],"age":36},"active":true,"note":null}')

  it('finds keys and values, case-insensitively, with their paths', () => {
    const { matches } = search(doc, 'A')
    const found = matches.map((m) => `${pathToString(m.path)}:${m.in}`)
    expect(found).toContain('$.user.name:key')
    expect(found).toContain('$.user.name:value')
    expect(found).toContain('$.user.tags[0]:value')
    expect(found).toContain('$.active:key')
    expect(search(doc, 'ADA').matches.map((m) => pathToString(m.path))).toEqual(['$.user.name'])
  })

  it('matches numbers, booleans and null', () => {
    expect(search(doc, '36').matches[0].path).toEqual(['user', 'age'])
    expect(search(doc, 'true').matches[0].path).toEqual(['active'])
    expect(search(doc, 'null').matches.some((m) => m.in === 'value' && m.path[0] === 'note')).toBe(true)
  })

  it('returns nothing for an empty query and caps huge result sets', () => {
    expect(search(doc, '  ').matches).toEqual([])
    const big = node(JSON.stringify(Array.from({ length: 1000 }, () => 'x')))
    const r = search(big, 'x', 50)
    expect(r.matches).toHaveLength(50)
    expect(r.truncated).toBe(true)
  })

  it('lists every ancestor so the tree can open down to a match', () => {
    const a = ancestors(search(doc, 'math').matches)
    expect([...a].sort()).toEqual([pathKey([]), pathKey(['user']), pathKey(['user', 'tags'])].sort())
  })
})
