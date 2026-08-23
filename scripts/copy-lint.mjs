// Deterministic checker for the copy rules that a string match can settle.
// Judgment-based rules live in .claude/skills/rogers-copy/SKILL.md instead.
//
// See docs/superpowers/specs/2026-08-17-copy-voice-skill-design.md

import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { RULES } from './copy-lint.config.mjs'

const COMPILED = RULES.map((rule) => ({
  ...rule,
  regex: new RegExp(rule.pattern, 'gi'),
}))

/**
 * Character offset to a 1-based { line, col }.
 * @param {string} text
 * @param {number} index
 */
function positionAt(text, index) {
  const before = text.slice(0, index)
  const line = before.split('\n').length
  const col = index - (before.lastIndexOf('\n') + 1) + 1
  return { line, col }
}

/**
 * True when nothing but an opener precedes `index`. Openers cover sentence
 * terminators plus the JSX tag ends, quotes, and braces that begin a string
 * literal or expression, which is where nearly all of this repo's prose lives.
 * @param {string} text
 * @param {number} index
 */
export function isSentenceStart(text, index) {
  let i = index - 1
  while (i >= 0 && /\s/.test(text[i])) i -= 1
  if (i < 0) return true
  return '.!?>{}([`"\'\u2018\u2019\u201c\u201d'.includes(text[i])
}

/**
 * @param {string} text
 * @returns {{ line: number, col: number, text: string, id: string, group: string, severity: 'error'|'warn' }[]}
 */
export function matchText(text) {
  const findings = []
  for (const rule of COMPILED) {
    rule.regex.lastIndex = 0
    let match
    while ((match = rule.regex.exec(text)) !== null) {
      if (match[0] === '') {
        rule.regex.lastIndex += 1
        continue
      }
      if (rule.anchor === 'sentence-start' && !isSentenceStart(text, match.index)) {
        continue
      }
      const { line, col } = positionAt(text, match.index)
      findings.push({
        line,
        col,
        text: match[0],
        id: rule.id,
        group: rule.group,
        severity: rule.severity,
      })
    }
  }
  return findings.sort((a, b) => a.line - b.line || a.col - b.col)
}

/**
 * Overwrite `chars[start..end)` with spaces, leaving newlines alone so line
 * numbers survive.
 * @param {string[]} chars
 * @param {number} start
 * @param {number} end
 */
function blank(chars, start, end) {
  for (let i = start; i < end && i < chars.length; i += 1) {
    if (chars[i] !== '\n') chars[i] = ' '
  }
}

// Matches known URL schemes immediately before a `:`, e.g. the `https:` in
// `https://example.com`. Used to tell a URL's `//` apart from a real comment.
// The `(?:^|[^A-Za-z0-9+.-])` left boundary is required: URL scheme
// characters are `[a-z][a-z0-9+.-]*`, so without a boundary this regex would
// also match a scheme name embedded at the end of a longer word or identifier
// — e.g. `nothttps:` or `abcfile:` — and wrongly exempt a real comment like
// `nothttps://this is a comment` from being blanked.
const URL_SCHEME = /(?:^|[^A-Za-z0-9+.-])(?:https?|ftp|mailto|file|data|wss?):$/i

/**
 * Blank out `//`, block, and HTML comments so their prose is not linted, while
 * keeping the string the same length so line and column numbers stay correct.
 *
 * A `//` is exempted from comment-stripping only when it is immediately
 * preceded by a known URL scheme (see `URL_SCHEME`), not by any `:`. Without
 * that check, `href="https://..."` would blank the remainder of its line and
 * hide any copy that follows it — but gating on scheme rather than a bare `:`
 * keeps a non-URL case like `case foo://this is a comment` correctly treated
 * as a comment.
 *
 * Known limitation: this is not a parser. A `//` inside a non-URL string
 * literal (e.g. `"see a//b for details"`) is still treated as a comment and
 * blanks the rest of its line — a false negative, not a false positive.
 * @param {string} text
 */
export function stripComments(text) {
  const chars = [...text]
  let i = 0
  while (i < chars.length) {
    const two = chars[i] + (chars[i + 1] ?? '')
    if (two === '//' && !URL_SCHEME.test(text.slice(0, i))) {
      const end = text.indexOf('\n', i)
      blank(chars, i, end === -1 ? chars.length : end)
      i = end === -1 ? chars.length : end
    } else if (two === '/*') {
      const end = text.indexOf('*/', i + 2)
      const stop = end === -1 ? chars.length : end + 2
      blank(chars, i, stop)
      i = stop
    } else if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4)
      const stop = end === -1 ? chars.length : end + 3
      blank(chars, i, stop)
      i = stop
    } else {
      i += 1
    }
  }
  return chars.join('')
}

/**
 * 1-based line numbers carrying an inline `copy-lint-ignore`. Collected from the
 * raw source, before stripping, because the marker usually sits in a comment.
 * @param {string} text
 */
export function findIgnoredLines(text) {
  const ignored = new Set()
  text.split('\n').forEach((line, index) => {
    if (line.includes('copy-lint-ignore')) ignored.add(index + 1)
  })
  return ignored
}

/**
 * The full pipeline for one file's contents.
 * @param {string} text
 */
export function lintText(text) {
  const ignored = findIgnoredLines(text)
  return matchText(stripComments(text)).filter((finding) => !ignored.has(finding.line))
}

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '..', '..')

/**
 * Visitor-facing copy only. Internal docs, code comments, and commit messages
 * are deliberately out of scope — see the spec's Non-goals.
 */
export const SCOPE = [
  'src/App.tsx',
  'src/components/**/*.tsx',
  'public/llms.txt',
  'public/resume.json',
  'index.html',
]

/**
 * @param {string[]} patterns
 * @returns {{ file: string, findings: ReturnType<typeof lintText> }[]}
 */
export function lintPaths(patterns) {
  const files = new Set()
  for (const pattern of patterns) {
    for (const match of globSync(pattern, { cwd: REPO_ROOT })) files.add(match)
  }
  return [...files]
    .sort()
    .map((file) => ({
      file,
      findings: lintText(readFileSync(resolve(REPO_ROOT, file), 'utf8')),
    }))
    .filter((result) => result.findings.length > 0)
}

/**
 * @param {string} file
 * @param {ReturnType<typeof lintText>[number]} finding
 */
export function formatFinding(file, finding) {
  const where = `${file}:${finding.line}:${finding.col}`
  return `${where.padEnd(44)} ${finding.severity.padEnd(5)} ${finding.group.padEnd(13)} ${finding.text}`
}

/**
 * Warn mode never fails. Fail mode fails only on `error` findings, so the
 * context-dependent warn tier can never block a build on its own.
 * @param {{ errors: number, warnings: number }} counts
 * @param {boolean} failMode
 * @returns {number}
 */
export function exitCodeFor(counts, failMode) {
  if (!failMode) return 0
  return counts.errors > 0 ? 1 : 0
}

/**
 * @param {string[]} argv
 * @returns {number} process exit code
 */
export function main(argv = []) {
  const failMode = argv.includes('--fail')
  const results = lintPaths(SCOPE)

  let errors = 0
  let warnings = 0
  for (const { file, findings } of results) {
    for (const finding of findings) {
      console.log(formatFinding(file, finding))
      if (finding.severity === 'error') errors += 1
      else warnings += 1
    }
  }

  const mode = failMode ? 'fail' : 'warn'
  console.log(`\ncopy-lint (${mode} mode): ${errors} error, ${warnings} warn`)
  if (!failMode && errors > 0) {
    console.log('Warn mode, so this does not fail the build. See issue #91.')
  }

  return exitCodeFor({ errors, warnings }, failMode)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.argv.slice(2))
}
