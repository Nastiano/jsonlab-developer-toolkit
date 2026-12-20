import { describe, expect, it } from 'vitest'
import { countNodes, pathToString, preview, print, sortKeys } from '../../src/lib/print.ts'
import { parse } from '../../src/lib/parser.ts'

const node = (text: string) => {
  const r = parse(text)
  if (!r.ok) throw new Error('bad fixture: ' + text)
  return r.node
}

describe('print', () => {
  const doc = '{"b":[1,{"x":null}],"a":"hi","e":{},"f":[]}'

  it('formats with 2 spaces, 4 spaces or tabs', () => {
    expect(print(node(doc), 2)).toBe('{\n  "b": [\n    1,\n    {\n      "x": null\n    }\n  ],\n  "a": "hi",\n  "e": {},\n  "f": []\n}')
    expect(print(node('{"a":[1]}'), 4)).toBe('{\n    "a": [\n        1\n    ]\n}')
    expect(print(node('{"a":1}'), 'tab')).toBe('{\n\t"a": 1\n}')
  })

  it('minifies', () => {
    expect(print(node('{ "a" : [ 1 , 2 ] ,\n "b" : { } }'), 0)).toBe('{"a":[1,2],"b":{}}')
  })

  it('round-trips: formatting never changes what the document means', () => {
    const text = '{"a":[1,2.50,{"b":"x\\ny"}],"c":true,"d":null,"é":"ü"}'
    expect(JSON.parse(print(node(text), 2))).toEqual(JSON.parse(text))
    expect(print(node(print(node(text), 4)), 0)).toBe(print(node(text), 0))
  })

  it('keeps numbers exactly as written, so nothing is rounded', () => {
    expect(print(node('[12345678901234567890, 1.0, 1E5, -0]'), 0)).toBe('[12345678901234567890,1.0,1E5,-0]')
  })

  it('keeps duplicate keys instead of silently dropping one', () => {
    expect(print(node('{"a":1,"a":2}'), 0)).toBe('{"a":1,"a":2}')
  })
})

describe('sortKeys', () => {
  it('sorts keys at every depth, leaving arrays in order', () => {
    expect(print(sortKeys(node('{"b":1,"a":{"z":1,"y":[{"d":1,"c":2}]}}')), 0)).toBe('{"a":{"y":[{"c":2,"d":1}],"z":1},"b":1}')
  })

  it('can sort only the top level', () => {
    expect(print(sortKeys(node('{"b":{"z":1,"y":2},"a":1}'), false), 0)).toBe('{"a":1,"b":{"z":1,"y":2}}')
  })

  it('is stable for duplicate keys and does not touch the original tree', () => {
    const original = node('{"b":1,"a":1,"a":2}')
    expect(print(sortKeys(original), 0)).toBe('{"a":1,"a":2,"b":1}')
    expect(print(original, 0)).toBe('{"b":1,"a":1,"a":2}')
  })
})

describe('paths and previews', () => {
  it('writes paths that can be pasted into code', () => {
    expect(pathToString([])).toBe('$')
    expect(pathToString(['users', 0, 'first name', 'a"b', '$x'])).toBe('$.users[0]["first name"]["a\\"b"].$x')
    expect(pathToString(['1a'])).toBe('$["1a"]')
  })

  it('counts nodes', () => {
    expect(countNodes(node('{"a":[1,2],"b":{"c":null}}'))).toBe(6)
  })

  it('previews containers and truncates long text', () => {
    expect(preview(node('{"a":1,"b":2}'))).toBe('{…}')
    expect(preview(node('{}'))).toBe('{}')
    expect(preview(node('[1,2,3]'))).toBe('[…]')
    expect(preview(node('[]'))).toBe('[]')
    expect(preview(node(JSON.stringify('x'.repeat(100))), 10)).toBe('"xxxxxxxx…')
    expect(preview(node('12.50'))).toBe('12.50')
  })
})
