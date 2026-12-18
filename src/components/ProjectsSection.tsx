import { useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ExternalLink } from '@/components/ExternalLink'
import { Section } from '@/components/Section'
import { TagList } from '@/components/TagList'
import { cn, LINK_CLASS } from '@/lib/utils'

interface Project {
  title: string
  description: string
  /** Set on unfinished work; shown as a pill in the header, e.g. "In progress". */
  status?: string
  /** Short tech/skill tags shown as pills, e.g. ["TypeScript", "React"]. */
  tags?: string[]
  /** Optional links out to the live project, repo, or case study. */
  links?: {
    href: string
    label: string
  }[]
  /**
   * Where the card sits in the single phone column, counting from 1. The
   * desktop columns are packed by height, and stacking them would put
   * stoopcheck fourth on a phone; this puts the list back in the order we
   * want to be read in. Use each of 1-6 exactly once.
   */
  readingOrder: number
}

// Public demo of the MTA train board (Render, default config). Used both for
// the card's "Live demo" link and the warm-up ping below.
const MTA_DEMO_URL = 'https://mta-train-board.onrender.com'

// Indexed by `readingOrder` - 1. Written out because Tailwind only emits the
// utilities it can see spelled out in the source, so `order-${n}` would come
// back as no CSS at all.
const MOBILE_ORDER_CLASSES = [
  'order-1',
  'order-2',
  'order-3',
  'order-4',
  'order-5',
  'order-6',
]

// The two desktop columns, left then right. Cards keep their natural height
// instead of being stretched to match a neighbour, so the columns only look
// even if their contents are balanced by hand: at ~450px wide these come out
// 888px and 1004px. "This site" and stoopcheck lead their columns; the rest
// are placed to even the two out. Adding a project or rewriting a description
// changes the balance, so re-check it then — the shorter three cards are
// interchangeable, which is the easiest lever.
//
// On mobile the two columns collapse into one list, ordered by each project's
// `readingOrder` rather than by column, so keep those in sync with this.
const PROJECT_COLUMNS: Project[][] = [
  [
    {
      readingOrder: 1,
      title: 'This site',
      description:
        "The old liroger.com was a generic template site that was a pain to keep current. I rebuilt it as a code-owned site (Vite, React, TypeScript, Tailwind, shadcn/Base UI) with content and design tracked as normal commits instead of a page builder. It was also built collaboratively with Claude Code: work planned as GitHub issues, implemented across git worktrees, shipped through PRs. That's what you're looking at right now.",
      tags: ['React', 'TypeScript', 'Tailwind CSS', 'Claude Code'],
      links: [{ href: 'https://github.com/rogerrli/online-portfolio', label: 'Source' }],
    },
    {
      readingOrder: 3,
      title: 'MTA train board',
      description:
        "Standing at home, I could never tell which nearby train I'd actually make. So I built a wall-mounted arrival board driven by a custom config of the stations around me: it factors in the walk time to each one so it only surfaces trains I can realistically catch, and shifts focus by time of day to prioritize my work commute in the morning. A Python/FastAPI backend polls the MTA's GTFS-Realtime feeds and serves a fullscreen touchscreen UI. Like this site, it was built collaboratively with Claude Code.",
      tags: ['Python', 'FastAPI', 'GTFS-Realtime', 'Claude Code'],
      links: [
        { href: `${MTA_DEMO_URL}/`, label: 'Live demo' },
        { href: 'https://github.com/rogerrli/mta-train-board', label: 'Source' },
      ],
    },
    {
      readingOrder: 5,
      title: 'VidMob: public API documentation',
      description:
        "VidMob's API documentation was internal-only and inconsistent, which slowed down both new integrations and partnership conversations. I overhauled the documentation strategy end to end and stood up a public-facing version, giving partners and prospects a self-serve technical reference instead of routing every question through an engineer.",
      tags: ['API Design', 'Technical Writing', 'Postman'],
    },
  ],
  [
    {
      readingOrder: 2,
      title: 'stoopcheck: NYC building history',
      description:
        "Finding an apartment in NYC is already hard enough, and although a building's violations and complaints are all public in NYC Open Data, they are spread across datasets nobody reads for fun. So I built stoopcheck. Type in an address or paste a StreetEasy link and it hands back a report for the building, or for just your apartment: violations and complaints by year, 311 calls and bedbug filings, who has owned it from ACRIS deeds, and what else that owner has registered with HPD. You can also compare buildings side by side or find the ones nearest you. It's one Go binary on AWS Lambda behind CloudFront, with a Cloudflare human check, rate limits and a budget kill switch, since I run it on a shoestring budget. It started as my way to learn Go. Now Claude Code writes the tests and code from my issues, Codex gives every PR a final review, and mutation testing in CI checks that the tests actually catch bugs, while I make the technical and product calls.",
      tags: ['Go', 'AWS Lambda', 'CloudFront', 'React', 'NYC Open Data', 'Claude Code', 'Codex'],
      links: [{ href: 'https://stoopcheck.com', label: 'Live site' }],
    },
    {
      readingOrder: 4,
      title: 'VidMob: integration platform',
      description:
        "Teams were losing time to manual, repetitive workflows connecting VidMob to the ad platforms and tools clients relied on. I architected and built roughly a dozen integrations (Groovy/Grails, OAuth1/OAuth2) across platforms like Facebook, Google, and Salesforce, replacing manual handoffs with automated syncs.",
      tags: ['Groovy/Grails', 'OAuth1/OAuth2', 'REST APIs'],
    },
    {
      readingOrder: 6,
      title: 'Jumbo: B2C to B2B2C transition',
      description:
        "Jumbo needed to evolve its consumer iOS app into a model that also served business partners, without losing the trust of existing users. As product manager, I set weekly roadmaps for the engineering team, prioritized user-data protection through the transition, and used analytics to steer feature decisions toward our KPI goals across several shipped iOS releases.",
      tags: ['Product Strategy', 'Data Privacy', 'Analytics'],
    },
  ],
]

export function ProjectsSection() {
  // Warm the MTA demo on load. It runs on Render's free plan, which spins the
  // service down when idle and cold-starts (~30–50s) on the next request; this
  // fire-and-forget ping wakes it while the visitor is still reading, so the
  // "Live demo" link is likely warm by the time they click. no-cors because we
  // only need the request to reach the server, not to read the response.
  useEffect(() => {
    fetch(`${MTA_DEMO_URL}/api/health`, { mode: 'no-cors' }).catch(() => {})
  }, [])

  return (
    <Section id="projects" title="Projects">
      {/* Two independent stacks rather than one grid: grid rows stretch every
          card to the tallest in the row, which left a short card beside a long
          one mostly empty. Each column packs its own cards at their natural
          height.

          On mobile the column wrappers go display:contents, which hands their
          cards to this flex container so `order` can interleave them back
          into reading order. That styles around the markup rather than
          matching it, so on a phone the cards are read by a screen reader,
          and focused by the keyboard, in column order rather than the order
          they appear in. Six self-contained cards in any order say the same
          thing, which is why it's tolerable here; it would not be on a form
          or on steps that build on each other. */}
      <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2 sm:items-start">
        {PROJECT_COLUMNS.map((column, columnIndex) => (
          <div key={columnIndex} className="contents sm:grid sm:content-start sm:gap-4">
            {column.map((project, i) => (
              <Card
                key={`${project.title}-${i}`}
                className={cn(
                  MOBILE_ORDER_CLASSES[project.readingOrder - 1],
                  'transition-all duration-200 sm:order-none hover:-translate-y-0.5 hover:shadow-lg hover:ring-accent/40'
                )}
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-heading text-base leading-snug font-medium">
                      {project.title}
                    </h3>
                    {project.status && (
                      <Badge
                        variant="outline"
                        className="mt-0.5 shrink-0 border-accent/40 font-mono text-xs font-normal text-accent-text"
                      >
                        {project.status}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="break-words text-muted-foreground">{project.description}</p>
                  <TagList tags={project.tags} />
                  {project.links && project.links.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                      {project.links.map((link) => (
                        <ExternalLink
                          key={link.href}
                          href={link.href}
                          className={cn('text-sm', LINK_CLASS)}
                        >
                          {link.label}
                        </ExternalLink>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ))}
      </div>
    </Section>
  )
}
