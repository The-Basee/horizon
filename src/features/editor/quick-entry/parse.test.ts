import { expect, it } from 'vitest'
import { type Kind, parse } from './parse'

/** A line back as text, with `[Group]name(subtitle)`, or where its problem is. */
function read(text: string): string {
  const result = parse(text)
  if ('problem' in result) return `problem ${result.problem.line}:${result.problem.column}`
  const signs: Record<Kind, string> = { request: '>', async: '~>', two_way: '<>', relation: '-' }
  return result.lines
    .map(({ steps, links, label }) => {
      const names = steps.map((items) =>
        items
          .map(({ name, subtitle, group }) =>
            [group && `[${group}]`, name, subtitle && `(${subtitle})`].filter(Boolean).join(''),
          )
          .join(','),
      )
      const chain = names.map((name, index) => {
        const kind = links[index]
        return kind ? `${name} ${signs[kind]} ` : name
      })
      return chain.join('') + (label === null ? '' : `: ${label}`)
    })
    .join('\n')
}

it.each([
  ['api > postgres: SQL', 'api > postgres: SQL'],
  ['api>postgres:SQL', 'api > postgres: SQL'],
  ['web > api > postgres', 'web > api > postgres'],
  ['API > Redis, PostgreSQL', 'API > Redis,PostgreSQL'],
  ['a, b > c, d: x', 'a,b > c,d: x'],
  ['Server / API ~> Worker', '[Server]API ~> Worker'],
  ['Server/API > Data/DB', '[Server]API > [Data]DB'],
  ['a <> b', 'a <> b'],
  ['a - b', 'a - b'],
  ['a > b ~> c <> d - e', 'a > b ~> c <> d - e'],
  ['a -> b', 'a > b'],
  ['API', 'API'],
  ['API, Web', 'API,Web'],
  ['API | Go', 'API(Go)'],
  ['Server / API | Go 1.26 > DB | main', '[Server]API(Go 1.26) > DB(main)'],
  ['API | CI/CD > DB', 'API(CI/CD) > DB'],
  ['API | > DB', 'API > DB'],
  ['micro-service > job-queue', 'micro-service > job-queue'],
  ['load - balancer', 'load - balancer'],
  ['"CI/CD" > Server', 'CI/CD > Server'],
  ['"a > b": x', 'problem 1:8'],
  ['"a, b" / "c: d" > e', '[a, b]c: d > e'],
  ['"a" - "b"', 'a - b'],
  ['a > b: 10:30', 'a > b: 10:30'],
  ['a > b: https://example.com/x?a=b', 'a > b: https://example.com/x?a=b'],
  ['a > "b:c": d', 'a > b:c: d'],
  ['a > b:', 'a > b'],
  ['  Web app   >   REST API  ', 'Web app > REST API'],
  ['قاعدة > خادم: طلب', 'قاعدة > خادم: طلب'],
  ['', ''],
  ['\n# a comment > here\n  # another\na > b\n', 'a > b'],
  ['a > b\r\nb > c', 'a > b\nb > c'],
  ['a >', 'problem 1:4'],
  ['> a', 'problem 1:1'],
  ['a > > b', 'problem 1:5'],
  ['a,, b', 'problem 1:3'],
  ['/ a', 'problem 1:1'],
  ['a / b / c', 'problem 1:7'],
  ['a < b', 'problem 1:3'],
  ['a: label', 'problem 1:2'],
  ['"a > b', 'problem 1:1'],
  ['"a" b > c', 'problem 1:5'],
  ['a | b | c', 'problem 1:7'],
  ['a > b\n\nb > ', 'problem 3:5'],
  [`${'x'.repeat(81)} > a`, 'problem 1:1'],
  [`a > b: ${'x'.repeat(61)}`, 'problem 1:7'],
])('grammar_table: reads "%s"', (text, expected) => {
  expect(read(text)).toBe(expected)
})
