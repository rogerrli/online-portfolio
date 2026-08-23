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
