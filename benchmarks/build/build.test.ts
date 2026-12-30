import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { build, parse } from './build.mjs'

const folder = join(process.cwd(), 'benchmarks')
const read = (path: string) => readFileSync(join(folder, path), 'utf8').replaceAll('\r\n', '\n')

describe('benchmarks', () => {
  it('has the files that the texts give, and no other', () => {
    const files: Record<string, string> = build(read('README.md'))

    for (const [path, text] of Object.entries(files))
      expect(read(path) === text, `${path} is out of date: run node benchmarks/build/build.mjs`).toBe(true)
    const written = readdirSync(folder).filter((name) => /\.(json|md)$/.test(name))
    expect(written.sort()).toEqual(Object.keys(files).sort())
  })

  it('gives an item the same id when lines are added around it', () => {
    const idOf = (text: string) =>
      parse('s0', `title: T\nabout: A\n${text}`).diagram.components.find((component) => component.name === 'API')?.id

    expect(idOf('group g "G"\n  db "Database"\n  api "API"\n')).toBe(idOf('api "API"\n'))
    // the UUIDv5 of "s0/api" in the URL namespace, computed with Python
    expect(idOf('api "API"\n')).toBe('d45d6a36-940e-5ed0-9526-923e61259f07')
  })

  it.each([
    ['api "API"\n    db "Database"', '2: wrong indent'],
    ['api "API"\napi "Again"', '2: "api" exists twice'],
    ['api "API" colour=red', '1: unknown "colour"'],
    ['api "API"\napi > db', '2: unknown item "db"'],
    ['api -> db', '1: not a header, an item or a connection'],
    ['api "API" icon=go icon=rust', '1: an attribute is written twice'],
    ['api "API" subtitle="Tasks', '1: not a header, an item or a connection'],
    ['title: One\ntitle: Two', '2: "title" is written twice'],
  ])('refuses %j with its line', (text, message) => {
    expect(() => parse('s0', text)).toThrow(`s0.txt:${message}`)
  })

  it('takes a header word as the key of an item', () => {
    const { diagram } = parse('s0', 'title: T\nabout: A\nabout "About"\ndb "Database"\nabout > db: Read')

    expect([diagram.components.length, diagram.connections.length]).toEqual([2, 1])
  })

  it('needs a title and a line for the table', () => {
    expect(() => parse('s0', 'about: A')).toThrow('no "title"')
    expect(() => parse('s0', 'title: T')).toThrow('no "about"')
  })

  it('replaces the table of a README with any line ends, or fails', () => {
    const readme = read('README.md')
    const old = readme.replace(/(<!-- table -->\n)[^]*(<!-- \/table -->)/, '$1old\n$2')

    expect(build(old.replaceAll('\n', '\r\n'))['README.md']).toBe(readme)
    expect(() => build('no table')).toThrow('marks of the table')
  })
})
