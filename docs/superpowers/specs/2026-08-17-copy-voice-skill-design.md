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
| `scripts/copy-lint.mjs` | Deterministic ban checker |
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

| Group | Terms |
|---|---|
| Punctuation | `—`, `&mdash;` (see title separators below) |
| Contrast construction | not just, not merely, isn't just |
| Vocabulary | delve, leverage, robust, seamless, streamline, utilize, comprehensive, holistic, realm, landscape, testament, synergy, paradigm, pivotal, myriad, plethora, elevate, unlock, empower, foster, groundbreaking, transformative, ensure, certainly |
| Resume-speak | responsible for, utilized, spearheaded, passionate about, proven track record |
| Hook openers | in today's, it's important to note, whether you're |
| Wrap-up tags | in conclusion, ultimately, at the end of the day |
| Formal transitions | furthermore, moreover, additionally |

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

Report each violation as `path:line:col`, the matched term, and its group. Exit 0 in warn mode regardless of findings; exit 1 in fail mode when any violation is found.

### Mode

Warn mode initially. Measured against `origin/main` at the time of writing, the in-scope files contain roughly 14 em dashes in visitor-facing copy plus 8 more inside code comments that the lint strips, and two instances of "not just" in `WorkingWithAiSection.tsx`. Hard-failing now turns CI red on all of them and keeps it red until #84 merges, which is itself blocked on #75 and #77. Flipping to fail is a separate issue, blocked on #84.

## Testing

`scripts/copy-lint.test.mjs`, run under `node --test`, with no new dependency:

1. A fixture string containing one violation from each of the seven groups. Assert all seven are caught, with correct group attribution.
2. A clean fixture string in Roger's actual voice. Assert zero findings.
3. A fixture with a banned term inside a `//` comment. Assert it is not reported.
4. A fixture with a banned term followed by `copy-lint-ignore`. Assert it is not reported.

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
