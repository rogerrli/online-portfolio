# Copy Voice Skill and Lint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Encode Roger's site and resume voice as a Claude Code skill, and enforce the mechanically checkable half of it with a CI lint.

**Architecture:** A data file (`copy-lint.config.mjs`) holds the ban list as regex source strings with severity and anchor metadata. A logic file (`copy-lint.mjs`) compiles those patterns, strips comments, honours inline ignores, walks the in-scope files, and reports findings. A skill file (`SKILL.md`) carries everything that needs judgment rather than matching. The two never restate each other: the skill points at the config for the term list.

**Tech Stack:** Node 24 ESM (`.mjs`), `node --test` and `node:assert` for tests, `node:fs` `globSync` for file walking. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-08-17-copy-voice-skill-design.md`
**Issue:** [#91](https://github.com/rogerrli/online-portfolio/issues/91)

## Execution status (paused 2026-08-17)

Executed with subagent-driven development. Resume at Task 3's verification steps.

| Task | State | Commits |
|---|---|---|
| 1. Config, matcher, anchoring | Complete, reviewed clean | `ebcf756` |
| 2. Comment stripping, ignore hatch | Complete, reviewed clean after 2 fix rounds | `c7c9280`, `a334f25`, `52d7bbb` |
| 3. File walking, reporting, exit codes | **Committed but NOT verified or reviewed** | `a11f99d` |
| 4. Wire into CI | Not started | — |
| 5. Write the skill | Not started | — |

**Task 3 needs care on resume.** Its implementer was interrupted after committing and never wrote a report, so none of its verification steps are known to have run. Before reviewing it, re-run Steps 5 through 8 from scratch: `npm test`, `npm run lint:copy` (confirm exit 0 and that no finding points at a line that is only a code comment), `node scripts/copy-lint.mjs --fail` (confirm exit 1), and `npm run lint`. Treat its passing state as unproven until then.

Deferred minor findings, for the final review to triage:

- Task 1: an unreachable empty-match guard in `matchText`, plan-mandated defensive code.
- Task 2: `//` inside a non-URL string literal still blanks the rest of its line, a documented false negative of the no-parser approach.

Two review findings were fixed rather than deferred, both traceable to errors in this plan rather than to the implementers: the `//` URL exemption was gated on any colon (so `case foo://comment` was wrongly exempted), and the replacement scheme regex initially lacked a left boundary (so `nothttps://` still bypassed it).

---

## Global Constraints

- **Node 24, ESM only.** The repo is `"type": "module"`. Use `import`, never `require`. CI pins `node-version: 24`.
- **No new dependencies.** Tests run under the built-in `node --test`. Do not add a test framework.
- **No wildcards in patterns.** No pattern in `copy-lint.config.mjs` may contain `\w*`, `\w+`, `.*`, or `.+`. Conjugations are enumerated alternations. Task 1 adds a test that enforces this.
- **This branch touches no copy files.** PR #84 owns the retrofit. Do not edit `src/App.tsx`, `src/components/**`, `public/llms.txt`, `public/resume.json`, or `index.html`. They are read by the lint, never written by this work.
- **Warn mode ships.** The CLI defaults to warn (always exit 0). Fail mode exists behind `--fail` but is not wired into CI by this plan.
- **Apostrophes.** This repo writes apostrophes as `&rsquo;` inside JSX. Every pattern containing an apostrophe must match `'`, `’`, and `&rsquo;`. Use the exported `AP` constant.
- **oxlint runs on everything.** `npm run lint` lints `scripts/` too. Keep the new files free of unused variables and undeclared globals.
- **Commit style.** Imperative subject under ~70 chars, body explaining why. End every commit message with:
  `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`

---

## File Structure

| File | Responsibility |
|---|---|
| `scripts/copy-lint.config.mjs` | Data only. The `AP` apostrophe class and the `RULES` array: id, pattern source, group, severity, optional anchor. No logic. |
| `scripts/copy-lint.mjs` | Logic only. Compiles patterns, strips comments, resolves ignores, matches, walks files, formats output, sets exit code. Exports its internals for testing. |
| `scripts/copy-lint.test.mjs` | All tests for both files above. |
| `.claude/skills/rogers-copy/SKILL.md` | Voice rules that need judgment. Points at the config rather than restating the term list. |
| `package.json` | Adds `test` and `lint:copy` scripts. |
| `.github/workflows/ci.yml` | Adds a test step and a copy-lint step. |

---

### Task 1: Config, core matcher, and sentence-start anchoring

**Files:**
- Create: `scripts/copy-lint.config.mjs`
- Create: `scripts/copy-lint.mjs`
- Create: `scripts/copy-lint.test.mjs`
- Modify: `package.json` (add a `test` script so the suite can run)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `AP` — string, regex source for an apostrophe character class.
  - `RULES` — array of `{ id: string, pattern: string, group: string, severity: 'error'|'warn', anchor?: 'sentence-start' }`.
  - `matchText(text: string) => Finding[]` where `Finding = { line: number, col: number, text: string, id: string, group: string, severity: 'error'|'warn' }`. `line` and `col` are 1-based.
  - `isSentenceStart(text: string, index: number) => boolean`, exported for testing.

Terms like `Ultimately,` and `Furthermore,` are only tells at the start of a sentence. Mid-clause they are ordinary words, and flagging them would train the reader to ignore the lint. The config carries `anchor: 'sentence-start'` on those rules and the matcher honours it, so no rule ships with a field nothing reads.

- [ ] **Step 1: Write the failing test**

Create `scripts/copy-lint.test.mjs`:

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { RULES } from './copy-lint.config.mjs'
import { matchText } from './copy-lint.mjs'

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test scripts/copy-lint.test.mjs`
Expected: FAIL with `Cannot find module './copy-lint.config.mjs'`.

- [ ] **Step 3: Write the config**

Create `scripts/copy-lint.config.mjs`:

```js
// The ban list for scripts/copy-lint.mjs. Data only — no logic lives here, so
// the list stays readable and the skill can point at one source of truth.
//
// Each `pattern` is regex source, compiled by the matcher with the `gi` flags.
// Conjugations are enumerated, never wildcarded: `elevat(e|es|ing|ed)` matches
// the four verb forms and deliberately misses "elevation" and "elevator". A
// test in copy-lint.test.mjs fails the build if a pattern grows an open suffix.
//
// Rationale and the error/warn split live in
// docs/superpowers/specs/2026-08-17-copy-voice-skill-design.md

/** Apostrophes appear as `&rsquo;` inside this repo's JSX, so match all three forms. */
export const AP = "(?:'|’|&rsquo;)"

/**
 * @typedef {'error'|'warn'} Severity
 * @typedef {{ id: string, pattern: string, group: string, severity: Severity, anchor?: 'sentence-start' }} Rule
 */

/** @type {Rule[]} */
export const RULES = [
  // Punctuation. Applies in titles too — see the spec's "Title separators"
  // section. Use an en dash or a colon instead.
  { id: 'em-dash', pattern: '—|&mdash;', group: 'punctuation', severity: 'error' },

  // The most-flagged LLM sentence shape.
  { id: 'not-just', pattern: '\\bnot just\\b', group: 'contrast', severity: 'error' },
  { id: 'not-merely', pattern: '\\bnot merely\\b', group: 'contrast', severity: 'error' },
  { id: 'isnt-just', pattern: `\\bisn${AP}t just\\b`, group: 'contrast', severity: 'error' },

  // Vocabulary that is never right in this voice.
  { id: 'delve', pattern: '\\bdelv(e|es|ing|ed)\\b', group: 'vocabulary', severity: 'error' },
  { id: 'utilize', pattern: '\\butiliz(e|es|ing|ed|ation)\\b', group: 'vocabulary', severity: 'error' },
  { id: 'synergy', pattern: '\\bsynerg(y|ies|istic)\\b', group: 'vocabulary', severity: 'error' },
  { id: 'paradigm', pattern: '\\bparadigms?\\b', group: 'vocabulary', severity: 'error' },
  { id: 'testament', pattern: '\\btestaments?\\b', group: 'vocabulary', severity: 'error' },
  { id: 'realm', pattern: '\\brealms?\\b', group: 'vocabulary', severity: 'error' },
  { id: 'myriad', pattern: '\\bmyriads?\\b', group: 'vocabulary', severity: 'error' },
  { id: 'plethora', pattern: '\\bplethoras?\\b', group: 'vocabulary', severity: 'error' },
  { id: 'groundbreaking', pattern: '\\bgroundbreaking\\b', group: 'vocabulary', severity: 'error' },
  { id: 'transformative', pattern: '\\btransformative\\b', group: 'vocabulary', severity: 'error' },
  { id: 'holistic', pattern: '\\bholistic(|ally)\\b', group: 'vocabulary', severity: 'error' },
  { id: 'pivotal', pattern: '\\bpivotal\\b', group: 'vocabulary', severity: 'error' },
  { id: 'unlock', pattern: '\\bunlock(|s|ing|ed)\\b', group: 'vocabulary', severity: 'error' },
  { id: 'empower', pattern: '\\bempower(|s|ing|ed|ment)\\b', group: 'vocabulary', severity: 'error' },

  // Resume-speak.
  { id: 'responsible-for', pattern: '\\bresponsible for\\b', group: 'resume-speak', severity: 'error' },
  { id: 'spearhead', pattern: '\\bspearhead(|s|ing|ed)\\b', group: 'resume-speak', severity: 'error' },
  { id: 'passionate-about', pattern: '\\bpassionate about\\b', group: 'resume-speak', severity: 'error' },
  { id: 'proven-track-record', pattern: '\\bproven track record\\b', group: 'resume-speak', severity: 'error' },

  // Hook openers. Only a tell at the start of a sentence.
  { id: 'in-todays', pattern: `\\bin today${AP}s\\b`, group: 'hook-opener', severity: 'error', anchor: 'sentence-start' },
  { id: 'important-to-note', pattern: `\\bit${AP}s important to note\\b`, group: 'hook-opener', severity: 'error', anchor: 'sentence-start' },
  { id: 'whether-youre', pattern: `\\bwhether you${AP}re\\b`, group: 'hook-opener', severity: 'error', anchor: 'sentence-start' },

  // Wrap-up tags.
  { id: 'in-conclusion', pattern: '\\bin conclusion\\b', group: 'wrap-up', severity: 'error' },
  { id: 'end-of-the-day', pattern: '\\bat the end of the day\\b', group: 'wrap-up', severity: 'error' },
  { id: 'ultimately', pattern: '\\bultimately\\b', group: 'wrap-up', severity: 'error', anchor: 'sentence-start' },

  // Formal transitions, only at the start of a sentence.
  { id: 'furthermore', pattern: '\\bfurthermore\\b', group: 'transition', severity: 'error', anchor: 'sentence-start' },
  { id: 'moreover', pattern: '\\bmoreover\\b', group: 'transition', severity: 'error', anchor: 'sentence-start' },
  { id: 'additionally', pattern: '\\badditionally\\b', group: 'transition', severity: 'error', anchor: 'sentence-start' },

  // Context-dependent. Each has a legitimate technical use, so these surface
  // for a second look rather than blocking.
  { id: 'ensure', pattern: '\\bensur(e|es|ing|ed)\\b', group: 'context', severity: 'warn' },
  { id: 'robust', pattern: '\\brobust(|ness|ly)\\b', group: 'context', severity: 'warn' },
  { id: 'landscape', pattern: '\\blandscapes?\\b', group: 'context', severity: 'warn' },
  { id: 'seamless', pattern: '\\bseamless(|ly)\\b', group: 'context', severity: 'warn' },
  { id: 'comprehensive', pattern: '\\bcomprehensive(|ly)\\b', group: 'context', severity: 'warn' },
  { id: 'certainly', pattern: '\\bcertainly\\b', group: 'context', severity: 'warn' },
  { id: 'foster', pattern: '\\bfoster(|s|ing|ed)\\b', group: 'context', severity: 'warn' },
  { id: 'elevate', pattern: '\\belevat(e|es|ing|ed)\\b', group: 'context', severity: 'warn' },
  { id: 'streamline', pattern: '\\bstreamlin(e|es|ing|ed)\\b', group: 'context', severity: 'warn' },
  { id: 'leverage', pattern: '\\bleverag(e|es|ing|ed)\\b', group: 'context', severity: 'warn' },
]
```

- [ ] **Step 4: Write the minimal matcher**

Create `scripts/copy-lint.mjs`:

```js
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
```

- [ ] **Step 5: Add a test script to package.json**

In `package.json`, inside `"scripts"`, add this entry directly after the `"lint"` line:

```json
    "test": "node --test scripts/*.test.mjs",
```

- [ ] **Step 6: Run the tests**

Run: `npm test`
Expected: all fourteen tests PASS. If `does not catch words that merely share a stem` fails, a pattern has an open suffix — fix the pattern, not the test.

- [ ] **Step 7: Verify oxlint is clean**

Run: `npm run lint`
Expected: no new findings under `scripts/`.

- [ ] **Step 8: Commit**

```bash
git add scripts/copy-lint.config.mjs scripts/copy-lint.mjs scripts/copy-lint.test.mjs package.json
git commit -F - <<'MSG'
Add the copy lint ban list, matcher, and anchoring

The list lives in copy-lint.config.mjs as data so the skill and the lint read
one source instead of two prose copies that drift apart.

Conjugations are enumerated rather than wildcarded. `elevat` followed by an open
suffix would swallow "elevation" and "elevator"; the enumerated alternation does
not. A test asserts no pattern contains an open suffix, since that rule is what
keeps the false positive rate low enough to trust.

Apostrophes match `'`, the curly form, and `&rsquo;`, because this repo writes
them as entities inside JSX.

Transition words anchor to the start of a sentence. "Ultimately," opening a
sentence is the tell; "ultimately" mid-clause is an ordinary word. The opener set
includes `>`, quotes, and braces so the anchor still fires on copy embedded in
JSX and in string literals, which is where nearly all of this repo's prose lives.

Refs #91

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
MSG
```

---

### Task 2: Comment stripping and the inline ignore

Code comments in this repo are prose that trips nearly every rule. The `ROLE_TITLES` comment in `src/App.tsx` alone contains three em dashes. Strip comments before matching, and give copy an escape hatch for legitimate hits.

Two ordering details matter. Comments are **blanked, not deleted**, so every line and column after them stays correct. And ignore markers are collected **before** stripping, because the marker itself usually lives in a comment.

**Files:**
- Modify: `scripts/copy-lint.mjs` (add `stripComments`, `findIgnoredLines`, `lintText`)
- Modify: `scripts/copy-lint.test.mjs` (append tests)

**Interfaces:**
- Consumes: `matchText` from Task 1.
- Produces:
  - `stripComments(text: string) => string` — same length as the input, comment bodies replaced with spaces, newlines preserved.
  - `findIgnoredLines(text: string) => Set<number>` — 1-based line numbers carrying `copy-lint-ignore`.
  - `lintText(text: string) => Finding[]` — the composed pipeline. This is what Task 3 calls.

- [ ] **Step 1: Write the failing tests**

Append to `scripts/copy-lint.test.mjs`. Add `stripComments`, `findIgnoredLines`, and `lintText` to the existing import from `./copy-lint.mjs`:

```js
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

test('positions survive comment stripping', () => {
  const source = '// a comment with an em dash —\nWe should delve here.'
  const [finding] = lintText(source)
  assert.equal(finding.line, 2)
  assert.equal(finding.id, 'delve')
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test`
Expected: FAIL with `SyntaxError: The requested module './copy-lint.mjs' does not provide an export named 'stripComments'`.

- [ ] **Step 3: Implement stripping, ignores, and the pipeline**

Add to `scripts/copy-lint.mjs`, below `isSentenceStart`:

```js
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
```

- [ ] **Step 4: Run the tests**

Run: `npm test`
Expected: all twenty-one tests PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/copy-lint.mjs scripts/copy-lint.test.mjs
git commit -F - <<'MSG'
Strip comments and honour an inline ignore marker

Code comments in this repo are prose that trips nearly every rule. The
ROLE_TITLES comment in src/App.tsx alone contains three em dashes.

Comments are blanked rather than deleted so line and column numbers stay correct
for everything after them. Ignore markers are collected before stripping, because
the marker itself usually sits in a comment and would otherwise be erased before
it could be read.

A `//` preceded by a colon is a URL scheme, not a comment. Without that check,
href="https://..." would blank the rest of its line and hide any copy after it.

Refs #91

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
MSG
```

---

### Task 3: File walking, reporting, and exit codes

Turn the library into a runnable tool.

**Files:**
- Modify: `scripts/copy-lint.mjs` (add `SCOPE`, `lintPaths`, `formatFinding`, `main`)
- Modify: `scripts/copy-lint.test.mjs` (append tests)
- Modify: `package.json` (add `lint:copy`)

**Interfaces:**
- Consumes: `lintText` from Task 2.
- Produces:
  - `SCOPE` — array of glob strings.
  - `lintPaths(patterns: string[]) => { file: string, findings: Finding[] }[]`.
  - `formatFinding(file: string, finding: Finding) => string`.
  - `main(argv: string[]) => number` — the exit code. Warn mode returns 0 always; `--fail` returns 1 when any `error` finding exists.

- [ ] **Step 1: Write the failing tests**

Append to `scripts/copy-lint.test.mjs`. Add `SCOPE`, `formatFinding`, `lintPaths`, and `exitCodeFor` to the existing import:

```js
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test`
Expected: FAIL with `does not provide an export named 'SCOPE'`.

- [ ] **Step 3: Implement the CLI layer**

Add these imports at the top of `scripts/copy-lint.mjs`, above the existing `RULES` import:

```js
import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
```

Then append to the bottom of the file:

```js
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
```

- [ ] **Step 4: Add the lint:copy script**

In `package.json`, inside `"scripts"`, add directly after the `"test"` entry:

```json
    "lint:copy": "node scripts/copy-lint.mjs",
```

- [ ] **Step 5: Run the tests**

Run: `npm test`
Expected: all twenty-six tests PASS.

- [ ] **Step 6: Run the lint against the real repo**

Run: `npm run lint:copy`
Expected: exit code 0, and a report listing roughly 14 em dash findings across `index.html`, `public/llms.txt`, `src/components/ProjectsSection.tsx`, `src/components/BeyondWorkSection.tsx`, and `src/components/WorkingWithAiSection.tsx`, plus two `not-just` findings in `WorkingWithAiSection.tsx`. The final line must read `copy-lint (warn mode): N error, M warn`.

Sanity check the output: **no finding may point at a line that is only a code comment.** If one does, comment stripping has a bug — fix Task 2's implementation rather than adding an ignore marker.

Confirm the exit code with `echo $?` immediately afterwards. It must be 0.

- [ ] **Step 7: Verify fail mode returns 1**

Run: `node scripts/copy-lint.mjs --fail`
Then: `echo $?`
Expected: exit code 1, because the pre-existing violations are still present until #84 lands. This confirms the flag works; CI does not use it yet.

- [ ] **Step 8: Verify oxlint is clean**

Run: `npm run lint`
Expected: no findings under `scripts/`.

- [ ] **Step 9: Commit**

```bash
git add scripts/copy-lint.mjs scripts/copy-lint.test.mjs package.json
git commit -F - <<'MSG'
Add file walking, reporting, and exit codes to copy-lint

Scope is visitor-facing copy only. Internal docs, code comments, and commit
messages keep their current freedom.

Warn mode always exits 0, so the pre-existing violations do not block CI while
PR #84 is still open. Fail mode exists behind --fail and works, but nothing wires
it up yet; only error findings can fail a build, never the context-dependent warn
tier.

Refs #91

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
MSG
```

---

### Task 4: Wire into CI

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: the `test` and `lint:copy` scripts from Tasks 1 and 3.
- Produces: nothing other tasks depend on.

- [ ] **Step 1: Add the steps**

In `.github/workflows/ci.yml`, replace the existing run block:

```yaml
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run build
```

with:

```yaml
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm test
      # Warn mode: reports findings without failing the build. Flipping this to
      # `npm run lint:copy -- --fail` is blocked on #84, which clears the
      # pre-existing violations. See issue #91.
      - run: npm run lint:copy
      - run: npm run build
```

- [ ] **Step 2: Verify the workflow parses**

Run: `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/ci.yml')); print('ok')"`
Expected: `ok`. If `yaml` is not installed, skip this step — GitHub validates on push.

- [ ] **Step 3: Run the full CI sequence locally**

Run each in order and confirm all succeed:

```bash
npm run typecheck
npm run lint
npm test
npm run lint:copy
npm run build
```

Expected: all five exit 0. `npm run lint:copy` prints findings but still exits 0.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/ci.yml
git commit -F - <<'MSG'
Run the test suite and copy lint in CI

copy-lint runs in warn mode: it reports findings without failing the build.

Flipping it to --fail is blocked on #84, which clears the pre-existing em dashes
and the two "not just" constructions. Hard-failing before then would leave CI red
on work this branch deliberately does not touch.

Refs #91

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
MSG
```

---

### Task 5: Write the skill

The skill carries what a string match cannot settle. It must not restate the term list; it points at the config so the two cannot drift.

**Files:**
- Create: `.claude/skills/rogers-copy/SKILL.md`

**Interfaces:**
- Consumes: `scripts/copy-lint.config.mjs` (referenced by path, not duplicated).
- Produces: nothing other tasks depend on.

- [ ] **Step 1: Write the skill file**

Create `.claude/skills/rogers-copy/SKILL.md` with this exact content:

````markdown
---
name: rogers-copy
description: Draft or revise copy for Roger's portfolio site and resume, and keep the two consistent. Use when writing or editing any visitor-facing text in this repo: section prose, project blurbs, experience descriptions, hero lines, microcopy, or resume entries in public/resume.json.
---

# Roger's copy

Voice rules for the portfolio site and resume. The mechanical bans are enforced
separately by `scripts/copy-lint.mjs`; this file covers what needs judgment.

**The term list is not repeated here.** It lives in `scripts/copy-lint.config.mjs`.
Read that file when you need it, and run `npm run lint:copy` when you are done.

## Person differs by artifact

- **Site copy is first person.** "I started in bioengineering research, moved into software."
- **Resume entries are subject-elided.** "Builds frontend features now, and knows the roadmap conversations around them."

This is deliberate, not an inconsistency. Do not normalize one to the other.

## Write like this

- **Specific over adjectival.** Use the number when one exists: "three teams", "about a dozen integrations". Never "several", "numerous", "multiple".
- **Verb-led and outcome-first.** What was done and what changed, not what was assigned.
- **Punctuate actively.** Commas, semicolons, and parentheses where the sentence wants them. Do not chain clauses with "and". Sparse punctuation reads as machine-written more reliably than em dashes do.
- **Vary sentence length.** At least one short declarative per paragraph. "The engineering was the easy part."
- **Details only Roger would know.** Advising Amazon on their Ads API. The Final Fantasy X campaign. Leaving product management over meetings. A generic claim is worth less than one specific fact.
- **End on a concrete detail**, never a summarizing line.
- **Do not overclaim.** Accuracy beats impressiveness. If you cannot source a claim, ask rather than inflate it.
- **Admitting a limit is a credibility device.** The strongest paragraph in the Working with AI section is the one conceding what Roger could not verify himself.
- **At most one joke per section**, placed last, where it lands as a punchline.
- Site prose wraps at a 60ch measure, so paragraphs run roughly three to five sentences.

## Do not write like this

The lint catches banned vocabulary and punctuation. These four need a reader:

- **Rule-of-three padding.** "Clear, compelling, and concise." Three adjectives doing one adjective's work.
- **Hedged ownership.** "Helped to", "worked to", "was involved in", "contributed to". Say what was actually done.
- **Hedged intensifiers.** "Spend real time on", "actual engineering workflow". The hedge weakens the claim it is trying to strengthen.
- **Aphoristic closers.** "That mix is what makes me useful." Replace with the concrete version: "I can sit in a roadmap conversation without needing a translator."
- **Template repetition across sibling items.** Four project cards sharing one problem/action/outcome shape reads as generated even when each card is fine alone. Vary the structure, not only the words.

## Keeping the site and resume in sync

The same role appears in both `src/App.tsx` (the `EXPERIENCE` array) and
`public/resume.json`. These must agree:

- Job title
- Company
- Dates
- Any quantity ("three teams", "about a dozen")
- Any technology claimed

Wording, length, and emphasis may differ freely. The resume line is usually
tighter. When you edit one, check the other.

**Report mismatches, do not silently reconcile them.** You cannot tell which
side is correct; Roger can.

## Editing the resume

`public/resume.json` is the source of truth; `public/resume.pdf` is generated
from it. The generator throws if content overflows onto a second page.

After any edit to `resume.json`:

```bash
npm run generate:resume-pdf
```

Confirm it exits cleanly. An unverified resume edit is not finished.

## Before you finish

```bash
npm run lint:copy
```

It runs in warn mode, so it reports without failing. Read the output anyway. A
finding on a line you just wrote is a finding you introduced.

If a flagged term is genuinely right in context, append `copy-lint-ignore` to
that line and say why in the PR description. Prefer rewriting.
````

- [ ] **Step 2: Verify the skill's term list did not drift**

Run: `grep -c "delve\|synergy\|paradigm" .claude/skills/rogers-copy/SKILL.md`
Expected: `0`. The skill must reference the config, never restate it. If this returns anything above 0, delete the duplicated list.

- [ ] **Step 3: Verify frontmatter parses**

Run: `head -5 .claude/skills/rogers-copy/SKILL.md`
Expected: a `---` fence, a `name:` line, a `description:` line, and a closing `---`.

- [ ] **Step 4: Commit**

```bash
git add .claude/skills/rogers-copy/SKILL.md
git commit -F - <<'MSG'
Add the rogers-copy skill

The skill carries only what a string match cannot settle: cadence, structural
variety, overclaiming, and fact parity between the site and the resume.

It points at scripts/copy-lint.config.mjs rather than restating the term list, so
the two cannot drift out of agreement.

The person-differs-by-artifact rule is deliberate. Site copy is first person;
resume entries are subject-elided. Normalizing one to the other would be wrong.

Closes #91

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
MSG
```

---

## Verification

Before opening the PR, run the whole sequence from a clean tree:

```bash
npm run typecheck
npm run lint
npm test
npm run lint:copy
npm run build
```

All five must exit 0.

Then confirm the scope boundary held:

```bash
git diff --name-only origin/main
```

Expected, and nothing else:

```
.claude/skills/rogers-copy/SKILL.md
.github/workflows/ci.yml
docs/superpowers/plans/2026-08-17-copy-voice-skill.md
docs/superpowers/specs/2026-08-17-copy-voice-skill-design.md
package.json
scripts/copy-lint.config.mjs
scripts/copy-lint.mjs
scripts/copy-lint.test.mjs
```

If `src/`, `public/`, or `index.html` appears in that list, a copy file was
edited. Revert it — PR #84 owns those.

## PR

Title: `Encode the site voice as a skill, with a copy lint in CI`
Body must contain `Closes #91`, and note that the lint ships in warn mode with
the flip to `--fail` blocked on #84.

Do not merge. Verify CI is green, post the Vercel preview URL, and stop.
