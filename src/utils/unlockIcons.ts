import type { IpStackQuality, UnlockItem } from '@/types/nodeExtra'

export type CuratedUnlockKey = 'gemini' | 'claude' | 'openai' | 'netflix' | 'disney' | 'hbo'

export interface CuratedUnlockSpec {
  key: CuratedUnlockKey
  label: string
  icon: string
  iconClass?: string
  width: number
  height: number
}

export interface ResolvedUnlockBadge extends CuratedUnlockSpec {
  tooltip: string
}

export const CURATED_UNLOCK_SPECS: readonly CuratedUnlockSpec[] = [
  { key: 'gemini', label: 'Gemini', icon: 'logos:google-gemini-icon', width: 13, height: 13 },
  { key: 'claude', label: 'Claude', icon: 'logos:claude-icon', width: 13, height: 13 },
  { key: 'openai', label: 'OpenAI', icon: 'simple-icons:openai', iconClass: 'text-foreground/90', width: 13, height: 13 },
  { key: 'netflix', label: 'Netflix', icon: 'logos:netflix-icon', width: 13, height: 13 },
  { key: 'disney', label: 'Disney+', icon: 'cbi:disney-plus', iconClass: 'text-[#0063e5] dark:text-[#38bdf8]', width: 14, height: 14 },
  { key: 'hbo', label: 'HBO', icon: 'simple-icons:hbo', iconClass: 'text-[#7c3aed] dark:text-[#c084fc]', width: 17, height: 13 },
]

const GEMINI_RE = /gemini/i
const CLAUDE_RE = /claude/i
const OPENAI_RE = /openai|chatgpt/i
const NETFLIX_RE = /netflix/i
const DISNEY_RE = /disney/i
const HBO_RE = /\bhbo\b|^max$/i

export function resolveCuratedUnlockKey(service: string): CuratedUnlockKey | null {
  if (GEMINI_RE.test(service))
    return 'gemini'
  if (CLAUDE_RE.test(service))
    return 'claude'
  if (OPENAI_RE.test(service))
    return 'openai'
  if (NETFLIX_RE.test(service))
    return 'netflix'
  if (DISNEY_RE.test(service))
    return 'disney'
  if (HBO_RE.test(service))
    return 'hbo'
  return null
}

export function findCuratedUnlockSpec(service: string): CuratedUnlockSpec | undefined {
  const key = resolveCuratedUnlockKey(service)
  if (!key)
    return undefined
  return CURATED_UNLOCK_SPECS.find(spec => spec.key === key)
}

function formatUnlockTooltip(label: string, item: UnlockItem, stackLabel?: string): string {
  const parts = [label]
  if (item.region)
    parts.push(`[${item.region}]`)
  if (item.method)
    parts.push(item.method)
  if (stackLabel)
    parts.push(stackLabel)
  return parts.join(' · ')
}

export function buildUnlockedServiceBadges(ipQuality?: {
  v4?: IpStackQuality
  v6?: IpStackQuality
}): ResolvedUnlockBadge[] {
  if (!ipQuality)
    return []

  const stacks: Array<{ label: string, unlocks: UnlockItem[] }> = []
  if (ipQuality.v4?.unlocks?.length)
    stacks.push({ label: 'IPv4', unlocks: ipQuality.v4.unlocks })
  if (ipQuality.v6?.unlocks?.length)
    stacks.push({ label: 'IPv6', unlocks: ipQuality.v6.unlocks })

  const results: ResolvedUnlockBadge[] = []
  for (const spec of CURATED_UNLOCK_SPECS) {
    const matched = stacks
      .map((stack) => {
        const item = stack.unlocks.find(u => resolveCuratedUnlockKey(u.service) === spec.key && u.status === 'unlocked')
        return item ? { stackLabel: stack.label, item } : null
      })
      .filter((entry): entry is { stackLabel: string, item: UnlockItem } => entry !== null)

    if (matched.length === 0)
      continue

    const first = matched[0]!
    const stackNote = stacks.length > 1 && matched.length < stacks.length ? first.stackLabel : undefined
    results.push({
      ...spec,
      tooltip: formatUnlockTooltip(spec.label, first.item, stackNote),
    })
  }
  return results
}
