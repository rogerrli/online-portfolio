import { useEffect, useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ExternalLink } from '@/components/ExternalLink'
import { Section } from '@/components/Section'
import { TagList } from '@/components/TagList'
import { useIsClamped } from '@/hooks/useIsClamped'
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
}

// Public demo of the MTA train board (Render, default config). Used both for
// the card's "Live demo" link and the warm-up ping below.
const MTA_DEMO_URL = 'https://mta-train-board.onrender.com'

// Each array item renders as one card in the grid below, so adding a
// project is just pushing a new object here — no layout changes needed.
const PROJECTS: Project[] = [
  {
    title: 'This site',
    description:
      "The old liroger.com was a generic template site that was a pain to keep current. I rebuilt it as a code-owned site (Vite, React, TypeScript, Tailwind, shadcn/Base UI) with content and design tracked as normal commits instead of a page builder. It was also built collaboratively with Claude Code: work planned as GitHub issues, implemented across git worktrees, shipped through PRs. That's what you're looking at right now.",
    tags: ['React', 'TypeScript', 'Tailwind CSS', 'Claude Code'],
    links: [{ href: 'https://github.com/rogerrli/online-portfolio', label: 'Source' }],
  },
  {
    title: 'stoopcheck: NYC building history',
    description:
      "Finding an apartment in NYC is already hard enough, and although a building's violations and complaints are all public in NYC Open Data, they are spread across datasets nobody reads for fun. So I built stoopcheck. Type in an address and it hands back a report: housing code violations and tenant complaints by year, what violations are still open, and 311 calls, each linked to the dataset it came from. It's one Go binary on AWS Lambda behind CloudFront, serving the JSON API and the React app. I also had to build in a Cloudflare human check, rate limits and a budget kill switch just in case bots or too many users got ahold of it, as I do have a shoestring budget for this. It also started as my way to learn Go and why it's so commonly used. I use Claude Code to help implement while I manage higher level technical and product decisions.",
    tags: ['Go', 'AWS Lambda', 'CloudFront', 'React', 'NYC Open Data', 'Claude Code'],
    links: [{ href: 'https://stoopcheck.com', label: 'Live site' }],
  },
  {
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
    title: 'VidMob: integration platform',
    description:
      "Teams were losing time to manual, repetitive workflows connecting VidMob to the ad platforms and tools clients relied on. I architected and built roughly a dozen integrations (Groovy/Grails, OAuth1/OAuth2) across platforms like Facebook, Google, and Salesforce, replacing manual handoffs with automated syncs.",
    tags: ['Groovy/Grails', 'OAuth1/OAuth2', 'REST APIs'],
  },
  {
    title: 'VidMob: public API documentation',
    description:
      "VidMob's API documentation was internal-only and inconsistent, which slowed down both new integrations and partnership conversations. I overhauled the documentation strategy end to end and stood up a public-facing version, giving partners and prospects a self-serve technical reference instead of routing every question through an engineer.",
    tags: ['API Design', 'Technical Writing', 'Postman'],
  },
  {
    title: 'Jumbo: B2C to B2B2C transition',
    description:
      "Jumbo needed to evolve its consumer iOS app into a model that also served business partners, without losing the trust of existing users. As product manager, I set weekly roadmaps for the engineering team, prioritized user-data protection through the transition, and used analytics to steer feature decisions toward our KPI goals across several shipped iOS releases.",
    tags: ['Product Strategy', 'Data Privacy', 'Analytics'],
  },
]

/**
 * One project. Title and skill pills always render in full; the body copy is
 * clamped behind a "Read more" toggle, because descriptions vary by ~3x in
 * length and the longest was setting the height of its whole grid row — which
 * left a short neighbor mostly empty, and on a phone ran past the viewport
 * before the next project's title.
 */
function ProjectCard({ project }: { project: Project }) {
  const [isExpanded, setIsExpanded] = useState(false)
  // Only the cards whose copy actually overflows the clamp get a toggle.
  const { ref, isClamped } = useIsClamped<HTMLParagraphElement>(!isExpanded)
  const bodyId = useId()

  return (
    <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:ring-accent/40">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-heading text-base leading-snug font-medium">{project.title}</h3>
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
        {/* Pills sit above the body: they're the fastest read of what a project
            involved, so they must never be the part that gets collapsed. */}
        <TagList tags={project.tags} className="mt-0" />
        <p
          ref={ref}
          id={bodyId}
          className={cn(
            'break-words text-muted-foreground',
            project.tags?.length && 'mt-3',
            // Two clamps because the single-column phone layout wraps the same
            // copy into ~1.4x the lines of a desktop column: both land around
            // the point where only the genuinely long descriptions get cut.
            !isExpanded && 'line-clamp-9 sm:line-clamp-7'
          )}
        >
          {project.description}
        </p>
        {isClamped && (
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={bodyId}
            onClick={() => setIsExpanded((wasExpanded) => !wasExpanded)}
            className={cn('mt-2 text-sm', LINK_CLASS)}
          >
            {isExpanded ? 'Show less' : 'Read more'}
            <span className="sr-only"> about {project.title}</span>
          </button>
        )}
        {project.links && project.links.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {project.links.map((link) => (
              <ExternalLink key={link.href} href={link.href} className={cn('text-sm', LINK_CLASS)}>
                {link.label}
              </ExternalLink>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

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
      <div className="grid gap-4 sm:grid-cols-2">
        {PROJECTS.map((project, i) => (
          <ProjectCard key={`${project.title}-${i}`} project={project} />
        ))}
      </div>
    </Section>
  )
}
