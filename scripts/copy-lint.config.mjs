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
