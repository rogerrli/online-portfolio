import { test } from 'node:test'
import assert from 'node:assert/strict'

import { RULES } from './copy-lint.config.mjs'
import {
  matchText,
  stripComments,
  findIgnoredLines,
  lintText,
  SCOPE,
  formatFinding,
  lintPaths,
  exitCodeFor,
} from './copy-lint.mjs'

test('catches one violation from each error group', () => {
  const findings = matchText(
    [
      'A line with an em dash — right there.',
      'This is not just a talking point.',
      'We should delve into the realm of synergy.',
      'Responsible for the rollout, and passionate about it.',
      'In conclusion, that is the summary.',
    ].join('\n'),
  )
  const groups = new Set(findings.map((f) => f.group))
  assert.ok(groups.has('punctuation'))
  assert.ok(groups.has('contrast'))
  assert.ok(groups.has('vocabulary'))
  assert.ok(groups.has('resume-speak'))
  assert.ok(groups.has('wrap-up'))
  assert.ok(findings.every((f) => f.severity === 'error'))
})

test('reports 1-based line and column', () => {
  const [finding] = matchText('clean line\nthen delve here')
  assert.equal(finding.line, 2)
  assert.equal(finding.col, 6)
  assert.equal(finding.text, 'delve')
})

test('clean copy produces no findings', () => {
  const clean = [
    'I started in bioengineering research, moved into software, spent a few',
    'years in product management, then came back to engineering. That last',
    'move was about meetings. The product years still pay off.',
  ].join('\n')
  assert.deepEqual(matchText(clean), [])
})

test('catches conjugations', () => {
  for (const word of ['delving', 'empowerment', 'elevated', 'spearheading', 'utilization']) {
    const findings = matchText(`We were ${word} on that.`)
    assert.equal(findings.length, 1, `expected to catch "${word}"`)
  }
})

test('does not catch words that merely share a stem', () => {
  for (const word of ['elevation', 'elevator', 'delvers', 'landscaping']) {
    assert.deepEqual(matchText(`The ${word} was fine.`), [], `false positive on "${word}"`)
  }
})

test('matches apostrophes written as HTML entities', () => {
  assert.equal(matchText('It&rsquo;s important to note that we shipped.').length, 1)
  assert.equal(matchText("It's important to note that we shipped.").length, 1)
})

test('is case insensitive', () => {
  assert.equal(matchText('Delve into it.').length, 1)
})

test('warn-tier terms carry warn severity', () => {
  const [finding] = matchText('The system is robust.')
  assert.equal(finding.severity, 'warn')
})

test('config contains no wildcard suffixes', () => {
  const banned = [/\\w\*/, /\\w\+/, /\.\*/, /\.\+/]
  for (const rule of RULES) {
    for (const pattern of banned) {
      assert.ok(
        !pattern.test(rule.pattern),
        `rule "${rule.id}" uses an open suffix; enumerate the conjugations instead`,
      )
    }
  }
})

test('every rule has the required shape', () => {
  const ids = new Set()
  for (const rule of RULES) {
    assert.equal(typeof rule.id, 'string')
    assert.equal(typeof rule.pattern, 'string')
    assert.equal(typeof rule.group, 'string')
    assert.ok(['error', 'warn'].includes(rule.severity), `bad severity on "${rule.id}"`)
    assert.ok(!ids.has(rule.id), `duplicate rule id "${rule.id}"`)
    ids.add(rule.id)
    assert.doesNotThrow(() => new RegExp(rule.pattern, 'gi'), `rule "${rule.id}" is not valid regex`)
  }
})

test('anchored terms match at the start of a sentence', () => {
  assert.equal(matchText('Ultimately, the build passed.').length, 1)
  assert.equal(matchText('It worked. Furthermore, it was fast.').length, 1)
  assert.equal(matchText('First line.\nMoreover, a second.').length, 1)
})

test('anchored terms do not match mid-sentence', () => {
  assert.deepEqual(matchText('The build ultimately passed.'), [])
  assert.deepEqual(matchText('We shipped it and additionally tested it.'), [])
})

test('anchored terms match after JSX and quoting punctuation', () => {
  assert.equal(matchText('<p>Ultimately, it shipped.</p>').length, 1)
  assert.equal(matchText("description: 'Ultimately, it shipped.',").length, 1)
})

test('unanchored terms still match anywhere', () => {
  assert.equal(matchText('We should delve deeper.').length, 1)
  assert.equal(matchText('So, in conclusion, we shipped.').length, 1)
})

test('stripComments blanks line comments but preserves length', () => {
  const source = 'const a = 1 // delve into the realm\nconst b = 2'
  const stripped = stripComments(source)
  assert.equal(stripped.length, source.length)
  assert.equal(stripped.split('\n').length, 2)
  assert.deepEqual(matchText(stripped), [])
})

test('stripComments blanks block and JSX comments', () => {
  const source = 'a\n/* delve\n   into the realm */\nb'
  const stripped = stripComments(source)
  assert.equal(stripped.length, source.length)
  assert.equal(stripped.split('\n').length, 4)
  assert.deepEqual(matchText(stripped), [])
})

test('stripComments blanks HTML comments', () => {
  const source = '<!-- delve into the realm -->\n<p>ok</p>'
  assert.deepEqual(matchText(stripComments(source)), [])
})

test('stripComments does not treat a URL as a comment', () => {
  const source = 'href="https://example.com" title="delve"'
  const findings = matchText(stripComments(source))
  assert.equal(findings.length, 1, 'the URL swallowed the rest of the line')
  assert.equal(findings[0].id, 'delve')
})

test('stripComments only exempts real URL schemes from the // check', () => {
  const urlSource = 'href="https://example.com" title="delve"'
  const urlFindings = matchText(stripComments(urlSource))
  assert.equal(urlFindings.length, 1, 'a genuine URL scheme should stay unblanked')
  assert.equal(urlFindings[0].id, 'delve')

  const caseSource = 'case foo://this delve is a comment'
  assert.deepEqual(
    matchText(stripComments(caseSource)),
    [],
    'a // not preceded by a URL scheme should still be treated as a comment',
  )
})

test('stripComments requires the URL scheme to start at a word boundary', () => {
  const embeddedHttps = 'nothttps://this delve is a comment'
  assert.deepEqual(
    matchText(stripComments(embeddedHttps)),
    [],
    'a scheme name embedded at the end of a longer word is not a real URL scheme',
  )

  const embeddedFile = 'abcfile://this delve is a comment too'
  assert.deepEqual(
    matchText(stripComments(embeddedFile)),
    [],
    'abcfile: is not the file: scheme, so this // must still be blanked as a comment',
  )

  const leadingUrl = 'https://example.com/delve'
  assert.equal(
    matchText(stripComments(leadingUrl)).length,
    1,
    'a URL scheme at the very start of the text must still be exempt',
  )

  const spacedUrl = ' https://example.com/delve'
  assert.equal(
    matchText(stripComments(spacedUrl)).length,
    1,
    'a URL scheme preceded by whitespace must still be exempt',
  )
})

test('positions survive comment stripping', () => {
  const source = '// a comment with an em dash —\nWe should delve here.'
  const [finding] = lintText(source)
  assert.equal(finding.line, 2)
  assert.equal(finding.id, 'delve')
})

test('findIgnoredLines returns 1-based line numbers carrying the marker', () => {
  const source = [
    'line one',
    'line two // copy-lint-ignore',
    'line three',
    'line four // copy-lint-ignore',
  ].join('\n')
  assert.deepEqual(findIgnoredLines(source), new Set([2, 4]))
})

test('copy-lint-ignore suppresses findings on its line', () => {
  const source = 'The landscape orientation is fine. // copy-lint-ignore\nBut delve is not.'
  const findings = lintText(source)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].id, 'delve')
})

test('lintText composes stripping, ignores, and matching', () => {
  const source = [
    '// delve in a comment is ignored',
    'const title = "VidMob — integration platform"',
    'const ok = "an ordinary line"',
  ].join('\n')
  const findings = lintText(source)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].id, 'em-dash')
  assert.equal(findings[0].line, 2)
})

test('scope covers the visitor-facing files and nothing else', () => {
  assert.deepEqual(SCOPE, [
    'src/App.tsx',
    'src/components/**/*.tsx',
    'public/llms.txt',
    'public/resume.json',
    'index.html',
  ])
  assert.ok(!SCOPE.some((p) => p.startsWith('docs/')), 'internal docs are out of scope')
})

test('formatFinding renders path, position, severity, group, and text', () => {
  const line = formatFinding('src/App.tsx', {
    line: 12,
    col: 5,
    text: 'delve',
    id: 'delve',
    group: 'vocabulary',
    severity: 'error',
  })
  assert.match(line, /src\/App\.tsx:12:5/)
  assert.match(line, /error/)
  assert.match(line, /vocabulary/)
  assert.match(line, /delve/)
})

test('lintPaths reads real files and returns per-file findings', () => {
  const results = lintPaths(['public/llms.txt'])
  assert.equal(results.length, 1)
  assert.equal(results[0].file, 'public/llms.txt')
  assert.ok(Array.isArray(results[0].findings))
})

test('lintPaths skips patterns that match nothing', () => {
  assert.deepEqual(lintPaths(['does/not/exist/*.tsx']), [])
})

test('warn-only findings never fail the build, even in fail mode', () => {
  assert.equal(exitCodeFor({ errors: 0, warnings: 3 }, true), 0)
  assert.equal(exitCodeFor({ errors: 2, warnings: 0 }, true), 1)
  assert.equal(exitCodeFor({ errors: 2, warnings: 0 }, false), 0)
})
