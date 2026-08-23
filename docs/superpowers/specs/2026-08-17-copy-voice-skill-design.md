# Design: `rogers-copy` skill and copy lint

Issue: [#91](https://github.com/rogerrli/online-portfolio/issues/91)
Date: 2026-08-17
Status: approved, not yet implemented

## Problem

The site's voice is consistent and deliberate, but the rules producing it are not written down anywhere executable. They live in three places: the finished copy, the rationale recorded in [#81](https://github.com/rogerrli/online-portfolio/issues/81) and [#84](https://github.com/rogerrli/online-portfolio/pull/84), and Roger's head. New copy has nothing to check itself against.

A model alone is not sufficient enforcement. PR #84 is a careful, deliberate pass whose stated purpose includes removing em dashes, and it still adds one:

```
+ <meta name="description" content="Roger Li — Senior Software Engineer in Brooklyn, NY" />
```

A person holding the rule in mind missed it. A string match would not have. That is the case for splitting enforcement from craft.

## Goals

1. Encode the voice as a Claude Code skill so drafting and revising start from the right rules.
2. Enforce the mechanically checkable subset in CI, independent of whether the skill is invoked.
3. Catch factual drift between the site and the resume.

## Non-goals

- Cover letters, LinkedIn, recruiter outreach. Scoped out deliberately.
- A general-purpose or shareable copywriting skill. This encodes one person's voice.
- Code comments, commit messages, and internal docs (`docs/`, `PRD.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`). These are not visitor-facing and keep their current freedom.
- Any change to how copy is stored or structured. This governs words, not architecture.
- The retrofit of existing violations. PR #84 owns that.

## Artifacts

| Path | Purpose |
|---|---|
| `.claude/skills/rogers-copy/SKILL.md` | Voice spec, drafting and revising guidance, sync rules |
| `scripts/copy-lint.mjs` | Deterministic ban checker, matching logic only |
| `scripts/copy-lint.config.mjs` | The ban list: groups, terms, severities, anchors |
| `scripts/copy-lint.test.mjs` | Fixture test, run under `node --test` |
| `package.json` | Adds `"lint:copy": "node scripts/copy-lint.mjs"` |
| `.github/workflows/ci.yml` | Adds a copy-lint step in warn mode |

## Division of responsibility

The skill owns judgment: drafting new copy, revising existing copy, sentence cadence, structural variety, and fact parity between `src/App.tsx` and `public/resume.json`.

The lint owns anything a string match settles. Rule-of-three padding, hedged ownership, and uniform cadence deliberately stay with the skill; regexes for those fire constantly on legitimate prose.

## Voice rules

Derived from the current copy plus the rationale in #81 and #84.

### Person differs by artifact

Site copy is first person: "I started in bioengineering research, moved into software." Resume entries in `resume.json` are subject-elided: "Builds frontend features now, and knows the roadmap conversations around them." This distinction is established by #84 and is not a stylistic accident.

### Positive rules

- Specific over adjectival. Use the number where one exists: "three teams", "about a dozen integrations".
- Verb-led and outcome-first. What was done and what changed, not what was assigned.
- Punctuate actively. Commas, semicolons, and parentheses where the sentence wants them. Do not chain clauses with "and". Sparse punctuation is now a stronger AI signal than em dashes.
- Vary sentence length deliberately. At least one short declarative per paragraph: "The engineering was the easy part."
- Replace generic claims with details only Roger would know. Advising Amazon on their Ads API. The Final Fantasy X campaign. Leaving product management over meetings.
- End on a concrete detail, not a summarizing line.
- Do not overclaim. #84 corrected two claims downward to match what actually happened. Accuracy beats impressiveness.
- Vary structure across sibling items. Four project cards sharing one problem/action/outcome template reads as generated even when each card is fine alone.
- Admitting a limit is a credibility device. The Working with AI section's strongest paragraph is the one conceding what Roger could not verify himself.
- At most one joke per section, placed last, where it lands as a punchline.
- Site prose wraps at the 60ch measure, so paragraphs run roughly three to five sentences.

### Banned, enforced by lint

Two severities. `error` terms are never right in this voice. `warn` terms are usually wrong but have legitimate uses, so they surface without blocking. After the fail-mode flip in step 3, only `error` findings fail the build.

The split exists because a flat list treats `delve` and `ensure` as equivalent, and they are not. Nobody writes `delve` by accident. `ensure` is an ordinary word that an earlier draft of this very document nearly used. A list that cries wolf gets ignored, and an ignored lint is worse than no lint because it looks like coverage.

#### Matching semantics

- Case-insensitive.
- Whole word, on word boundaries.
- Some patterns match only at the start of a sentence, marked in the Anchor column. `Ultimately,` opening a sentence is the tell. "ultimately" mid-clause is just a word.

#### Conjugations

Terms are stored as a stem plus an enumerated alternation of the forms that word actually has, one regex per term:

```js
{ pattern: /\bdelv(e|es|ing|ed)\b/i,        group: 'vocabulary', severity: 'error' }
{ pattern: /\bempower(|s|ing|ed|ment)\b/i,  group: 'vocabulary', severity: 'error' }
{ pattern: /\belevat(e|es|ing|ed)\b/i,      group: 'context',    severity: 'warn'  }
```

Two approaches were rejected. Listing every form as its own string is roughly a hundred hand-maintained entries where a forgotten form is a silent hole. Wildcard suffixing (`/\bdelv\w*\b/`) is worse: `elevat\w*` swallows **elevation** and **elevator**, and `foster\w*` catches a surname. **No pattern in the config may use `\w*` or an equivalent open suffix.** The enumerated form catches *elevate, elevates, elevating, elevated* and deliberately misses *elevation* and *elevator*, which is a distinction a wildcard cannot express and a reader can verify at a glance.

Only the forms a word genuinely has:

- Verbs take the full set: `delve`, `utilize`, `elevate`, `streamline`, `leverage`, `ensure`, `foster`, `unlock`, `empower`, `spearhead`.
- Nouns take a plural only: `realm`, `myriad`, `plethora`, `paradigm`, `testament`, `landscape`.
- Adjectives usually take nothing: `groundbreaking`, `transformative`, `pivotal`, `seamless`, `comprehensive`, `holistic`.

Some conjugations shift a term from tell to legitimate usage. `leveraged` is a finance term, `utilization` is ordinary in a systems context. Both sit in tiers that surface rather than block.

#### Severity: error

| Group | Terms | Anchor |
|---|---|---|
| Punctuation | `—`, `&mdash;` | anywhere, titles included |
| Contrast construction | not just, not merely, isn't just | anywhere |
| Vocabulary | delve, utilize, synergy, paradigm, testament, realm, myriad, plethora, groundbreaking, transformative, holistic, pivotal, unlock, empower | anywhere |
| Resume-speak | responsible for, spearheaded, passionate about, proven track record | anywhere |
| Hook openers | in today's, it's important to note, whether you're | sentence start |
| Wrap-up tags | in conclusion, at the end of the day | anywhere |
| Wrap-up tags | ultimately | sentence start |
| Formal transitions | furthermore, moreover, additionally | sentence start |

#### Severity: warn

| Group | Terms | Anchor |
|---|---|---|
| Context-dependent | ensure, robust, landscape, seamless, comprehensive, certainly, foster, elevate, streamline, leverage | anywhere |

Each of these has a legitimate use in a technical context. `robust` describes systems, `landscape` is a CSS value, `ensure` is ordinary English. They are flagged because they are also the most common AI vocabulary, and seeing them prompts a second look rather than a rewrite.

#### Title separators

`ProjectsSection.tsx` uses em dashes structurally rather than in prose:

```
title: 'VidMob — integration platform'
```

This is typography, not an AI tell, so it is a genuine edge case for a flat ban. Ruling: **the ban applies everywhere in scope, titles included.** Use an en dash (`–`) or a colon instead. An en dash is not on the ban list and passes the lint.

This keeps the lint context-free, which is the whole reason it is trustworthy. A rule that exempts "titles" requires the lint to know what a title is, which means parsing, which is the complexity this design is avoiding.

### Banned, enforced by judgment

- Rule-of-three padding. Three adjectives doing one adjective's work.
- Hedged ownership: "helped to", "worked to", "was involved in", "contributed to".
- Hedged intensifiers: "spend real time on", "actual engineering workflow".
- Aphoristic closers: "that mix is what makes me useful".
- Uniform cadence across a paragraph.

## Sync rules

Where a role appears in both `src/App.tsx` and `public/resume.json`, these must agree:

- Job title
- Company
- Dates
- Any quantity ("three teams", "about a dozen")
- Any technology claimed

Wording, length, and emphasis may differ freely. The resume line will usually be tighter.

The check runs whenever either file is edited. A mismatch is reported, not silently reconciled, because the correct side cannot be inferred.

## Resume constraint

`public/resume.json` is the source of truth; `public/resume.pdf` is generated from it by `scripts/generate-resume-pdf.mjs`, which throws on overflow to a second page. One-page fit is therefore already machine-enforced and needs no restating as a rule.

What the skill adds is procedural: after any edit to `resume.json`, run `npm run generate:resume-pdf` and confirm a clean exit. An unverified edit is not finished.

## Lint implementation

### Scope

Visitor-facing copy only, matching #84's file list:

- `src/App.tsx`
- `src/components/**/*.tsx`
- `public/llms.txt`
- `public/resume.json`
- `index.html`

> Note for review: during design discussion `docs/` was mentioned as in scope. It is excluded here, to keep the boundary at "visitor-facing" and to match #84. Flag if that is wrong.

### Distinguishing copy from code

`src/App.tsx` mixes both, and its code comments are prose that would trip nearly every rule. The `ROLE_TITLES` comment alone contains three em dashes.

Approach: strip `//` line comments and `/* */` block comments, then scan what remains. Provide an inline `copy-lint-ignore` comment as an escape hatch.

This is cheap and adds no parser dependency. Known limitation: a banned single word appearing inside an identifier, a `className`, or an import path can false-positive. Most of the ban list is multi-word phrases, so this should be rare, and the escape hatch covers it. Upgrade to JSX parsing and text-node-only checking if false positives prove annoying in practice, not before.

### Output

Report each violation as `path:line:col`, the matched term, its group, and its severity.

Exit 0 in warn mode regardless of findings. In fail mode, exit 1 if any `error` finding exists; `warn` findings are printed but never affect the exit code.

### Mode

Warn mode initially. Measured against `origin/main` at the time of writing, the in-scope files contain roughly 14 em dashes in visitor-facing copy plus 8 more inside code comments that the lint strips, and two instances of "not just" in `WorkingWithAiSection.tsx`. Hard-failing now turns CI red on all of them and keeps it red until #84 merges, which is itself blocked on #75 and #77. Flipping to fail is a separate issue, blocked on #84.

## Testing

`scripts/copy-lint.test.mjs`, run under `node --test`, with no new dependency:

1. A fixture containing one violation from each group. Assert all are caught, with correct group **and severity** attribution.
2. A clean fixture in Roger's actual voice. Assert zero findings.
3. A fixture with a banned term inside a `//` comment. Assert it is not reported.
4. A fixture with a banned term followed by `copy-lint-ignore`. Assert it is not reported.
5. Conjugations, positive: `delving`, `empowerment`, `elevated`, `spearheading` are all caught.
6. Conjugations, negative: `elevation`, `elevator`, and `delvers` are **not** caught. This is the test that would fail if someone "simplifies" a pattern to a wildcard.
7. Anchoring: `Ultimately, the build passed.` is caught; `it ultimately passed` is not.
8. Severity and exit code: a fixture containing only `warn` terms exits 0 even in fail mode.
9. Config integrity: assert no pattern in `copy-lint.config.mjs` contains `\w*`, `.*`, or an equivalent open suffix. The no-wildcard rule is load-bearing enough to test rather than document.

The skill itself gets no automated test. It is validated by use; the retrofit in #84 is its first real exercise.

## Sequencing

| Step | Work | Status |
|---|---|---|
| 1 | Skill, lint, fixture test, npm script, CI step in warn mode | This issue, #91 |
| 2 | Retrofit existing violations | PR #84, open, blocked on #75 and #77 |
| 3 | Flip lint to fail mode | Separate issue, blocked on step 2 |

Step 1 touches no file that #84 modifies, so the two can proceed in parallel.

## Decisions recorded

| Decision | Choice | Rationale |
|---|---|---|
| Audience | Roger only | Encodes one voice; a general version would be generic |
| Artifacts | Site copy and resume | Cover letters and LinkedIn scoped out |
| Sync model | Same facts, wording may differ | Preserves per-medium tuning; matches existing practice |
| Em dashes | Banned outright, existing retrofitted | Only Claude overuses them versus human writers, and this site is Claude-written |
| "not just X" | Banned outright, existing retrofitted | Most-flagged LLM sentence shape |
| Under-punctuation | Adopted as a positive rule | Stronger current AI signal than em dashes |
| Shape | Skill plus lint script | Two-thirds of the ruleset is mechanically checkable |
| Lint severity | Warn first, fail after retrofit | Avoids red CI on pre-existing violations |
| Write access | Skill edits directly, PR is the review gate | Matches existing workflow |
| Location | In-repo, not personal | Version-controls alongside the copy it governs |
| Ban list severity | Two tiers, error and warn | Roughly six terms are context-dependent; a list that cries wolf gets ignored |
| Matching | Case-insensitive, word-boundary, enumerated conjugations | Deterministic and readable; wildcards cannot distinguish *elevate* from *elevation* |
| Transition words | Anchored to sentence start | `Ultimately,` is the tell; "ultimately" mid-clause is a word |
| List location | `scripts/copy-lint.config.mjs` | Skill and lint read one source, so the two cannot drift |
