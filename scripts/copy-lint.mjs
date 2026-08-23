// Deterministic checker for the copy rules that a string match can settle.
// Judgment-based rules live in .claude/skills/rogers-copy/SKILL.md instead.
//
// See docs/superpowers/specs/2026-08-17-copy-voice-skill-design.md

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

/**
 * Blank out `//`, block, and HTML comments so their prose is not linted, while
 * keeping the string the same length so line and column numbers stay correct.
 *
 * A `//` preceded by `:` is a URL scheme, not a comment. Without that check,
 * `href="https://..."` would blank the remainder of its line and hide any copy
 * that follows it.
 * @param {string} text
 */
export function stripComments(text) {
  const chars = [...text]
  let i = 0
  while (i < chars.length) {
    const two = chars[i] + (chars[i + 1] ?? '')
    if (two === '//' && chars[i - 1] !== ':') {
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
