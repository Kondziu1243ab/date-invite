import type { BiomeId } from './graphics'

export type Difficulty = 'chill' | 'classic' | 'pro'

export type DifficultyConfig = {
  label: string
  emoji: string
  description: string
  summitStart: number
  totalDuration: number
  hazardIntervalMultiplier: number
  eventWindMultiplier: number
  eventDurationMultiplier: number
  sideDamage: boolean
}

export type BiomeStage = {
  id: BiomeId
  label: string
  until: number
}

export type StageBriefing = {
  badge: string
  title: string
  watchOut: string[]
  tip: string
  buttonLabel: string
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  chill: {
    label: 'Chill',
    emoji: '🌿',
    description: 'Relaxed climb: cliff walls bounce you gently, lighter crosswinds.',
    summitStart: 46_000,
    totalDuration: 90_000,
    hazardIntervalMultiplier: 1.0,
    eventWindMultiplier: 1.0,
    eventDurationMultiplier: 1.0,
    sideDamage: false,
  },
  classic: {
    label: 'Classic',
    emoji: '🧭',
    description: 'Cliff walls deal damage! Stronger gusts and slightly denser obstacles.',
    summitStart: 52_000,
    totalDuration: 104_000,
    hazardIntervalMultiplier: 0.86,
    eventWindMultiplier: 1.18,
    eventDurationMultiplier: 1.15,
    sideDamage: true,
  },
  pro: {
    label: 'Steep',
    emoji: '⛰️',
    description: 'Steep challenge: jagged walls, fierce squalls, dense drops, and a longer route.',
    summitStart: 58_000,
    totalDuration: 118_000,
    hazardIntervalMultiplier: 0.74,
    eventWindMultiplier: 1.38,
    eventDurationMultiplier: 1.25,
    sideDamage: true,
  },
}

export const STAGE_BRIEFINGS: Record<BiomeId, StageBriefing> = {
  mallorca: {
    badge: 'Stage 1 of 3 • 0m – 250m',
    title: '🌊 Mallorca Sea Cliff',
    watchOut: [
      'Loose limestone rocks tumbling from above',
      'Slippery sea-spray holds high above the Mediterranean',
      'Falling off the bottom edge (and cliff walls on Classic / Steep)',
    ],
    tip: 'Tap left or right to climb above the sea and collect ★ trail stars.',
    buttonLabel: 'Begin Climb',
  },
  alpine: {
    badge: 'Stage 2 of 3 • 250m – 510m',
    title: '🏔️ Alpine Cloudline',
    watchOut: [
      'Sharp falling icicles & heavier alpine gravity',
      'Strong snow squalls blowing across the ridge',
      'Slicker horizontal drift between hops',
    ],
    tip: 'Counter-hop into the wind and grab ❤️ hearts to recover lives.',
    buttonLabel: 'Continue Climb',
  },
  summit: {
    badge: 'Stage 3 of 3 • Basecamp Checkpoint ⛰️',
    title: '✨ Twilight Summit',
    watchOut: [
      'Twilight bats gliding left and right across the cliffs',
      'Glowing meteors streaking down from the night sky',
      'Sudden high-altitude ridge updrafts',
    ],
    tip: 'Lives restored to 3! Collect ★ trail stars on your final push to 1000m.',
    buttonLabel: 'Climb to Summit',
  },
}

export const PHYSICS = {
  maxLives: 3,
  gravity: 760,
  hopVy: -345,
  hopVx: 165,
  hopBoostMs: 140,
  hitVy: -225,
  floorBounceVy: -315,
  invulnerableMs: 850,
  baseScrollSpeed: 88,
  climbBoostThreshold: 0.46,
  climbBoostMultiplier: 2.1,
  maxAltitudeMeters: 1000,
} as const

export const getBiomesForDifficulty = (diff: Difficulty): readonly BiomeStage[] => {
  const cfg = DIFFICULTY_CONFIGS[diff]
  return [
    { id: 'mallorca', label: '🌊 Mallorca Cliff', until: Math.round(cfg.summitStart * 0.48) },
    { id: 'alpine', label: '🏔️ Alpine Cloudline', until: cfg.summitStart },
    { id: 'summit', label: '✨ Twilight Summit', until: cfg.totalDuration },
  ]
}

export const biomeAt = (elapsed: number, diff: Difficulty): BiomeStage => {
  const biomes = getBiomesForDifficulty(diff)
  return biomes.find((biome) => elapsed < biome.until) ?? biomes[biomes.length - 1]
}
