import { useCallback, useEffect, useRef, useState } from 'react'
import { Application, Container, Graphics, Rectangle, type Ticker } from 'pixi.js'

export type ClimbGameResult = {
  stars: number
}

type EventBanner = {
  title: string
  subtitle: string
  type: 'slip' | 'dizzy' | 'squall' | 'vibe'
}

type ClimbGameProps = {
  initialDifficulty?: Difficulty
  onBiomeReached?: (stage: 2 | 3) => void
  onComplete: (result: ClimbGameResult) => void
}

type GameState = 'stage_intro' | 'playing' | 'paused' | 'gameover' | 'victory'
type BiomeId = 'mallorca' | 'alpine' | 'summit'
type EntityKind = 'hazard' | 'star' | 'heart'
type Metrics = { width: number; height: number; xScale: number; yScale: number; unit: number }

type StageBriefing = {
  badge: string
  title: string
  watchOut: string[]
  tip: string
  buttonLabel: string
}

const STAGE_BRIEFINGS: Record<BiomeId, StageBriefing> = {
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

type Entity = {
  view: Container
  graphics: Graphics
  kind: EntityKind
  hazardVariant?: 'bat' | 'meteor'
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  spin: number
  active: boolean
}

type ChalkPuff = {
  view: Graphics
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  active: boolean
  tint?: number
}

type WallSegment = {
  view: Graphics
  y: number
}

type SlipSequence = {
  phase: 'freeze' | 'falling' | 'splash_pause'
  timerMs: number
  startX: number
  startY: number
  seaTargetY: number
  savedLastHeart: boolean
}

type Runtime = {
  state: GameState
  stageIntroBiome: BiomeId
  elapsed: number
  visualTime: number
  lives: number
  stars: number
  biome: BiomeId
  player: {
    x: number
    y: number
    vx: number
    vy: number
    invulnerableUntil: number
    armPose: -1 | 1
    hopBoostUntil: number
  }
  metrics: Metrics
  seaY: number
  seaRehideUntil: number
  slipSequence: SlipSequence | null
  slipTriggered: boolean
  dizzyRemainingMs: number
  nextHazardAt: number
  nextStarAt: number
  nextHeartAt: number
  eventEndsAt: number
  eventWind: number
  eventLift: number
  message: string | null
  messageEndsAt: number
  lastHudAt: number
  hasReachedCheckpoint: boolean
  stage2Shown: boolean
  stage3Started: boolean
  freezeUntil: number
  eventBanner: EventBanner | null
  postFreezeAction: (() => void) | null
  alpineEventTriggered: boolean
  summitEventTriggered: boolean
  difficulty: Difficulty
  alpineStart: number
  summitStart: number
  totalDuration: number
}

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
    hazardIntervalMultiplier: 0.82,
    eventWindMultiplier: 1.25,
    eventDurationMultiplier: 1.2,
    sideDamage: true,
  },
  pro: {
    label: 'Steep',
    emoji: '⛰️',
    description: 'Steep challenge: jagged walls, fierce squalls, dense drops, and a longer route.',
    summitStart: 58_000,
    totalDuration: 118_000,
    hazardIntervalMultiplier: 0.68,
    eventWindMultiplier: 1.55,
    eventDurationMultiplier: 1.35,
    sideDamage: true,
  },
}

export const getBiomesForDifficulty = (diff: Difficulty) => {
  const cfg = DIFFICULTY_CONFIGS[diff]
  return [
    { id: 'mallorca' as BiomeId, label: '🌊 Mallorca Cliff', until: Math.round(cfg.summitStart * 0.48) },
    { id: 'alpine' as BiomeId, label: '🏔️ Alpine Cloudline', until: cfg.summitStart },
    { id: 'summit' as BiomeId, label: '✨ Twilight Summit', until: cfg.totalDuration },
  ] as const
}

const biomeAt = (elapsed: number, diff: Difficulty) => {
  const biomes = getBiomesForDifficulty(diff)
  return biomes.find((biome) => elapsed < biome.until) ?? biomes[biomes.length - 1]
}

const createMetrics = (width: number, height: number): Metrics => ({
  width,
  height,
  xScale: Math.max(width / 340, 0.72),
  yScale: Math.max(height / 520, 0.72),
  unit: Math.max(Math.min(width / 340, height / 520), 0.72),
})

function drawClimber(
  view: Graphics,
  size: number,
  biome: BiomeId,
  armPose: -1 | 1,
): void {
  view.clear()
  const u = size / 64

  // Climbing backpack behind torso
  view.roundRect(-14 * u, -8 * u, 28 * u, 24 * u, 7 * u)
    .fill(biome === 'summit' ? 0xc87d4b : biome === 'mallorca' ? 0x2a7b88 : 0x3b6e5f)
    .stroke({ width: 1.5 * u, color: 0x1e2426 })

  // Trailing sage scarf in Twilight Summit
  if (biome === 'summit') {
    view.moveTo(-6 * u, -9 * u)
      .quadraticCurveTo(-20 * u, -2 * u, -24 * u, 10 * u)
      .quadraticCurveTo(-15 * u, 12 * u, -8 * u, -3 * u)
      .closePath()
      .fill(0x528273)
      .stroke({ width: 1.2 * u, color: 0x1e2426 })
  }

  // Legs / hiking boots
  view.roundRect(-9 * u, 13 * u, 7 * u, 11 * u, 3 * u).fill(0x2f373a)
  view.roundRect(2 * u, 13 * u, 7 * u, 11 * u, 3 * u).fill(0x2f373a)
  view.roundRect(-10 * u, 21 * u, 8 * u, 5 * u, 2.5 * u).fill(0x6d4c3d)
  view.roundRect(2 * u, 21 * u, 8 * u, 5 * u, 2.5 * u).fill(0x6d4c3d)

  // Torso jacket
  const jacketColor =
    biome === 'summit' ? 0x2f5d50 : biome === 'alpine' ? 0x456982 : 0xd98a4e

  view.roundRect(-11 * u, -10 * u, 22 * u, 25 * u, 8 * u)
    .fill(jacketColor)
    .stroke({ width: 1.6 * u, color: 0x1e2426 })

  // Climbing harness belt
  view.rect(-11 * u, 8 * u, 22 * u, 3.5 * u).fill(0x22282a)
  view.circle(0, 9.7 * u, 2.5 * u).fill(0xd9a05b)

  // Reaching arms (alternates higher reach depending on left/right hop)
  const leftReachY = armPose === -1 ? -22 * u : -11 * u
  const rightReachY = armPose === 1 ? -22 * u : -11 * u

  view.moveTo(-10 * u, -4 * u)
    .lineTo(-19 * u, leftReachY)
    .stroke({ width: 4.5 * u, color: jacketColor, cap: 'round' })
  view.circle(-19 * u, leftReachY, 3.4 * u)
    .fill(0xf0d2b8)
    .stroke({ width: 1.2 * u, color: 0x1e2426 })

  view.moveTo(10 * u, -4 * u)
    .lineTo(19 * u, rightReachY)
    .stroke({ width: 4.5 * u, color: jacketColor, cap: 'round' })
  view.circle(19 * u, rightReachY, 3.4 * u)
    .fill(0xf0d2b8)
    .stroke({ width: 1.2 * u, color: 0x1e2426 })

  // Head
  view.circle(0, -19 * u, 10.5 * u)
    .fill(0xf5dcc6)
    .stroke({ width: 1.6 * u, color: 0x1e2426 })

  view.circle(-3.8 * u, -19.5 * u, 1.6 * u).fill(0x1e2426)
  view.circle(3.8 * u, -19.5 * u, 1.6 * u).fill(0x1e2426)

  // Confident grin
  view.moveTo(-3 * u, -15 * u)
    .quadraticCurveTo(0, -13 * u, 3 * u, -15 * u)
    .stroke({ width: 1.5 * u, color: 0x1e2426, cap: 'round' })

  // Headwear
  if (biome === 'summit') {
    view.arc(0, -21 * u, 11 * u, Math.PI, Math.PI * 2)
      .fill(0x3a6b5c)
      .stroke({ width: 1.4 * u, color: 0x1e2426 })
    view.roundRect(-11 * u, -23 * u, 22 * u, 4.5 * u, 2.2 * u)
      .fill(0x2b5044)
      .stroke({ width: 1.2 * u, color: 0x1e2426 })
    view.circle(0, -33 * u, 3.5 * u)
      .fill(0xe8e5dd)
      .stroke({ width: 1.2 * u, color: 0x1e2426 })
  } else {
    const helmetColor = biome === 'alpine' ? 0xd9e4ec : 0xf4ede0
    view.arc(0, -21 * u, 11.4 * u, Math.PI, Math.PI * 2)
      .fill(helmetColor)
      .stroke({ width: 1.5 * u, color: 0x1e2426 })
    if (biome === 'alpine') {
      view.roundRect(-3.5 * u, -27.5 * u, 7 * u, 4 * u, 1.5 * u)
        .fill(0x374151)
        .stroke({ width: 1 * u, color: 0x1e2426 })
      view.circle(0, -25.5 * u, 1.4 * u).fill(0xfef08a)
    } else {
      // Sunlit Mallorca climbing helmet vent stripe
      view.roundRect(-4 * u, -29 * u, 8 * u, 2.8 * u, 1.4 * u).fill(0x2a9d8f)
    }
  }
}

function drawSea(view: Graphics, metrics: Metrics): void {
  view.clear()
  const { width, height, unit } = metrics
  const waterH = height * 0.42

  // Main Mediterranean turquoise body
  view.rect(-20, 8 * unit, width + 40, waterH).fill(0x218696)
  // Deeper blue lower band
  view.rect(-20, waterH * 0.45, width + 40, waterH * 0.55).fill({ color: 0x175f70, alpha: 0.72 })

  // Wavy crest & sunlit foam line
  view.moveTo(-20, 12 * unit)
  const waves = 7
  const segW = (width + 40) / waves
  for (let i = 0; i < waves; i += 1) {
    const sx = -20 + i * segW
    view.quadraticCurveTo(sx + segW * 0.25, 0, sx + segW * 0.5, 9 * unit)
    view.quadraticCurveTo(sx + segW * 0.75, 17 * unit, sx + segW, 9 * unit)
  }
  view.lineTo(width + 20, 26 * unit)
    .lineTo(-20, 26 * unit)
    .closePath()
    .fill(0x45b5c4)

  // Foam highlights
  for (let i = 0; i < waves; i += 1) {
    const sx = -10 + i * segW
    view.roundRect(sx + segW * 0.15, 22 * unit + (i % 2) * 14 * unit, segW * 0.42, 3 * unit, 1.5 * unit)
      .fill({ color: 0xe6f7fa, alpha: 0.48 })
  }
}

function drawWallSegment(view: Graphics, metrics: Metrics, biome: BiomeId, stepHeight: number): void {
  view.clear()
  const wallW = 19 * metrics.xScale

  const rockMain =
    biome === 'mallorca' ? 0xcab595 : biome === 'alpine' ? 0x6c7d8c : 0x3b4452
  const rockEdge =
    biome === 'mallorca' ? 0x9b8362 : biome === 'alpine' ? 0x4c5a67 : 0x262d38
  const accent =
    biome === 'mallorca' ? 0x6d8c69 : biome === 'alpine' ? 0xd9e8f5 : 0xd49b4b

  view.poly([
    0, 0,
    wallW, 0,
    wallW + 5 * metrics.xScale, stepHeight * 0.35,
    wallW - 2 * metrics.xScale, stepHeight * 0.7,
    wallW, stepHeight,
    0, stepHeight,
  ], true)
    .fill(rockMain)
    .stroke({ width: 1.5, color: rockEdge })

  view.poly([
    metrics.width, 0,
    metrics.width - wallW, 0,
    metrics.width - wallW - 4 * metrics.xScale, stepHeight * 0.42,
    metrics.width - wallW + 2 * metrics.xScale, stepHeight * 0.78,
    metrics.width - wallW, stepHeight,
    metrics.width, stepHeight,
  ], true)
    .fill(rockMain)
    .stroke({ width: 1.5, color: rockEdge })

  view.roundRect(wallW - 4 * metrics.xScale, stepHeight * 0.28, 7 * metrics.xScale, 5 * metrics.yScale, 2.5)
    .fill(accent)
  view.roundRect(metrics.width - wallW - 3 * metrics.xScale, stepHeight * 0.65, 7 * metrics.xScale, 5 * metrics.yScale, 2.5)
    .fill(accent)

  view.moveTo(4 * metrics.xScale, stepHeight * 0.5)
    .lineTo(wallW - 4 * metrics.xScale, stepHeight * 0.56)
    .stroke({ width: 1.2, color: rockEdge, alpha: 0.6 })
  view.moveTo(metrics.width - 4 * metrics.xScale, stepHeight * 0.2)
    .lineTo(metrics.width - wallW + 4 * metrics.xScale, stepHeight * 0.25)
    .stroke({ width: 1.2, color: rockEdge, alpha: 0.6 })
}

function drawEntity(entity: Entity, biome: BiomeId, unit: number): void {
  const { graphics } = entity
  graphics.clear()

  if (entity.kind === 'star') {
    entity.radius = 11 * unit
    graphics.star(0, 0, 4, entity.radius, entity.radius * 0.45, 0)
      .fill(0xf3c669)
      .stroke({ width: 1.4 * unit, color: 0xb47926 })
    graphics.circle(0, 0, entity.radius * 0.25).fill(0xffffff)
    return
  }

  if (entity.kind === 'heart') {
    entity.radius = 14 * unit
    const r = entity.radius
    graphics.circle(-r * 0.45, -r * 0.2, r * 0.55).fill(0xc9514d)
      .circle(r * 0.45, -r * 0.2, r * 0.55).fill(0xc9514d)
      .poly([-r, 0, r, 0, 0, r * 1.18], true).fill(0xc9514d)
    graphics.circle(-r * 0.35, -r * 0.35, r * 0.16).fill({ color: 0xffffff, alpha: 0.72 })
    return
  }

  if (biome === 'summit') {
    if (entity.hazardVariant === 'bat') {
      // Sleek twilight bat gliding horizontally
      entity.radius = 13 * unit
      const u = unit
      // Curved wings
      graphics.moveTo(-22 * u, -4 * u)
        .quadraticCurveTo(-13 * u, -13 * u, -4 * u, -2 * u)
        .quadraticCurveTo(-11 * u, 6 * u, -18 * u, 3 * u)
        .closePath()
        .fill(0x3a354d)
        .stroke({ width: 1.2 * u, color: 0x1e1b29 })
      graphics.moveTo(22 * u, -4 * u)
        .quadraticCurveTo(13 * u, -13 * u, 4 * u, -2 * u)
        .quadraticCurveTo(11 * u, 6 * u, 18 * u, 3 * u)
        .closePath()
        .fill(0x3a354d)
        .stroke({ width: 1.2 * u, color: 0x1e1b29 })
      // Cute body & pointed ears
      graphics.poly([-4.5 * u, -5 * u, -6 * u, -12 * u, -1 * u, -7 * u], true).fill(0x4b4463)
      graphics.poly([4.5 * u, -5 * u, 6 * u, -12 * u, 1 * u, -7 * u], true).fill(0x4b4463)
      graphics.ellipse(0, 0, 6.5 * u, 8.5 * u)
        .fill(0x4b4463)
        .stroke({ width: 1.2 * u, color: 0x1e1b29 })
      // Glowing twilight eyes
      graphics.circle(-2.3 * u, -2 * u, 1.5 * u).fill(0xfde68a)
      graphics.circle(2.3 * u, -2 * u, 1.5 * u).fill(0xfde68a)
      return
    }

    // Pretty glowing falling meteor with layered comet tail (trail points toward -Y)
    entity.radius = 14 * unit
    const u = unit
    // Outer warm amber-rose comet tail
    graphics.moveTo(-9 * u, -2 * u)
      .quadraticCurveTo(-4 * u, -26 * u, 0, -40 * u)
      .quadraticCurveTo(4 * u, -26 * u, 9 * u, -2 * u)
      .closePath()
      .fill({ color: 0xf4a261, alpha: 0.42 })
    // Inner golden shimmer tail
    graphics.moveTo(-5.5 * u, 0)
      .quadraticCurveTo(-2 * u, -18 * u, 0, -30 * u)
      .quadraticCurveTo(2 * u, -18 * u, 5.5 * u, 0)
      .closePath()
      .fill({ color: 0xfde68a, alpha: 0.72 })
    // Luminous halo & faceted star-crystal core
    graphics.circle(0, 2 * u, 13 * u).fill({ color: 0xfbbf24, alpha: 0.28 })
    graphics.poly([
      0, 12 * u,
      9.5 * u, 3 * u,
      7 * u, -7 * u,
      -7 * u, -7 * u,
      -9.5 * u, 3 * u,
    ], true)
      .fill(0xe76f51)
      .stroke({ width: 1.4 * u, color: 0xfef3c7 })
    graphics.circle(-2 * u, 1.5 * u, 3.6 * u).fill(0xfef3c7)
  } else if (biome === 'alpine') {
    entity.radius = 18 * unit
    const r = entity.radius
    graphics.poly([-r * 0.65, -r * 0.8, r * 0.65, -r * 0.8, 0, r * 1.05], true)
      .fill(0xb8dcf0)
      .stroke({ width: 1.5 * unit, color: 0x4f7896 })
    graphics.poly([-r * 0.28, -r * 0.65, r * 0.28, -r * 0.65, 0, r * 0.5], true).fill(0xeef8ff)
  } else {
    // Mallorca loose warm limestone boulder
    entity.radius = 16 * unit
    const r = entity.radius
    graphics.poly([
      -r * 0.72, -r * 0.38,
      0, -r * 0.9,
      r * 0.8, -r * 0.32,
      r * 0.7, r * 0.62,
      -r * 0.22, r * 0.86,
      -r * 0.88, r * 0.34,
    ], true)
      .fill(0xb59e7d)
      .stroke({ width: 1.5 * unit, color: 0x705d44 })
    graphics.moveTo(-r * 0.3, -r * 0.22)
      .lineTo(r * 0.25, r * 0.18)
      .stroke({ width: 1.5 * unit, color: 0xdccbb0 })
  }
}

function drawBackdrop(view: Graphics, metrics: Metrics, biome: BiomeId): void {
  view.clear()
  const { width, height, unit } = metrics

  if (biome === 'mallorca') {
    // Sunny Mediterranean sky fading from crisp azure top to warm coastal haze
    view.rect(0, 0, width, height * 0.5).fill(0xdbeefa)
    view.rect(0, height * 0.5, width, height * 0.5).fill(0xeef4f2)
    // Soft sun glow
    view.circle(width * 0.76, height * 0.18, 26 * unit).fill({ color: 0xfef3c7, alpha: 0.85 })
    view.circle(width * 0.76, height * 0.18, 46 * unit).fill({ color: 0xfde68a, alpha: 0.25 })
    // Gentle Mediterranean clouds
    view.roundRect(width * 0.14, height * 0.26, width * 0.34, 15 * unit, 7.5 * unit).fill({ color: 0xffffff, alpha: 0.65 })
    view.roundRect(width * 0.48, height * 0.4, width * 0.28, 13 * unit, 6.5 * unit).fill({ color: 0xffffff, alpha: 0.52 })
    return
  }

  if (biome === 'alpine') {
    view.rect(0, 0, width, height * 0.45).fill(0xe5eef6)
    view.rect(0, height * 0.45, width, height * 0.55).fill(0xd0e0ee)
    view.poly([
      0, height * 0.68,
      width * 0.22, height * 0.48,
      width * 0.48, height * 0.62,
      width * 0.74, height * 0.44,
      width, height * 0.62,
      width, height,
      0, height,
    ], true).fill({ color: 0x9eb8cf, alpha: 0.45 })
    view.roundRect(width * 0.1, height * 0.22, width * 0.36, 18 * unit, 9 * unit).fill({ color: 0xffffff, alpha: 0.48 })
    view.roundRect(width * 0.54, height * 0.34, width * 0.32, 16 * unit, 8 * unit).fill({ color: 0xffffff, alpha: 0.42 })
    return
  }

  // Twilight Summit dusk horizon & starry sky
  view.rect(0, 0, width, height * 0.42).fill(0x232d3b)
  view.rect(0, height * 0.42, width, height * 0.34).fill(0x3a4354)
  view.rect(0, height * 0.76, width, height * 0.24).fill(0x6e5148)
  view.circle(width * 0.5, height * 0.74, 44 * unit).fill({ color: 0xf59e0b, alpha: 0.18 })
  for (let i = 0; i <= 5; i += 1) {
    const lx = (width / 5) * i
    view.circle(lx, 14 * unit, 3.6 * unit).fill({ color: 0xfde68a, alpha: 0.85 })
    view.circle(lx, 14 * unit, 9 * unit).fill({ color: 0xfbbf24, alpha: 0.18 })
  }
}

export default function ClimbGame({
  initialDifficulty = 'chill',
  onBiomeReached,
  onComplete,
}: ClimbGameProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<{
    start: () => void
    startCheckpoint: () => void
    dismissStageIntro: () => void
    pause: () => void
    hop: (direction: -1 | 1) => void
  } | null>(null)
  const onBiomeReachedRef = useRef(onBiomeReached)
  onBiomeReachedRef.current = onBiomeReached
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  const [gameState, setGameState] = useState<GameState>('stage_intro')
  const [stageIntroBiome, setStageIntroBiome] = useState<BiomeId>('mallorca')
  const [stageIntroReady, setStageIntroReady] = useState(true)
  const stageIntroReadyRef = useRef(true)
  const [lives, setLives] = useState(3)
  const [stars, setStars] = useState(0)
  const [hasCheckpoint, setHasCheckpoint] = useState(false)
  const [biome, setBiome] = useState<BiomeId>('mallorca')
  const [progress, setProgress] = useState(0)
  const [altitude, setAltitude] = useState(0)
  const [isDizzy, setIsDizzy] = useState(false)
  const [isSlipping, setIsSlipping] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [eventBanner, setEventBanner] = useState<EventBanner | null>(null)
  const [error, setError] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty)
  const difficultyRef = useRef<Difficulty>(initialDifficulty)

  const selectDifficulty = useCallback((nextDifficulty: Difficulty) => {
    difficultyRef.current = nextDifficulty
    setDifficulty(nextDifficulty)
  }, [])

  const startGame = useCallback(() => controlsRef.current?.start(), [])
  const restartFromCheckpoint = useCallback(() => controlsRef.current?.startCheckpoint(), [])
  const dismissStageIntro = useCallback(() => controlsRef.current?.dismissStageIntro(), [])
  const togglePause = useCallback(() => controlsRef.current?.pause(), [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let app: Application | null = null
    let finishTimer: number | null = null
    let introGuardTimer: number | null = null
    let resizeObserver: ResizeObserver | null = null
    let tickerUpdate: ((ticker: Ticker) => void) | null = null

    const playerView = new Graphics()
    const dizzyStarsView = new Graphics()
    const backdrop = new Graphics()
    const particleLayer = new Container()
    const wallLayer = new Container()
    const seaView = new Graphics()
    const chalkLayer = new Container()
    const itemLayer = new Container()
    const hazardLayer = new Container()
    const playerLayer = new Container()

    const particles: Graphics[] = []
    const wallSegments: WallSegment[] = []
    const entities: Entity[] = []
    const entityPool: Entity[] = []
    const chalkPuffs: ChalkPuff[] = []
    const chalkPool: ChalkPuff[] = []

    const initDiff = difficultyRef.current
    const initCfg = DIFFICULTY_CONFIGS[initDiff]
    const initMetrics = createMetrics(Math.max(host.clientWidth, 1), Math.max(host.clientHeight, 1))
    const runtime: Runtime = {
      state: 'stage_intro',
      stageIntroBiome: 'mallorca',
      elapsed: 0,
      visualTime: 0,
      lives: 3,
      stars: 0,
      biome: 'mallorca',
      player: {
        x: initMetrics.width / 2,
        y: initMetrics.height * 0.56,
        vx: 0,
        vy: 0,
        invulnerableUntil: 0,
        armPose: 1,
        hopBoostUntil: 0,
      },
      metrics: initMetrics,
      seaY: initMetrics.height * 0.78,
      seaRehideUntil: 0,
      slipSequence: null,
      slipTriggered: false,
      dizzyRemainingMs: 0,
      nextHazardAt: 1200,
      nextStarAt: 2200,
      nextHeartAt: Infinity,
      eventEndsAt: 0,
      eventWind: 0,
      eventLift: 0,
      message: null,
      messageEndsAt: 0,
      lastHudAt: 0,
      hasReachedCheckpoint: false,
      stage2Shown: false,
      stage3Started: false,
      freezeUntil: 0,
      eventBanner: null,
      postFreezeAction: null,
      alpineEventTriggered: false,
      summitEventTriggered: false,
      difficulty: initDiff,
      alpineStart: Math.round(initCfg.summitStart * 0.48),
      summitStart: initCfg.summitStart,
      totalDuration: initCfg.totalDuration,
    }

    const applyDifficulty = (nextDifficulty: Difficulty) => {
      const config = DIFFICULTY_CONFIGS[nextDifficulty]
      runtime.difficulty = nextDifficulty
      runtime.alpineStart = Math.round(config.summitStart * 0.48)
      runtime.summitStart = config.summitStart
      runtime.totalDuration = config.totalDuration
    }

    const syncHud = (force = false) => {
      if (!force && runtime.elapsed - runtime.lastHudAt < 100) return
      runtime.lastHudAt = runtime.elapsed
      const ratio = Math.min(1, runtime.elapsed / runtime.totalDuration)
      setLives(runtime.lives)
      setStars(runtime.stars)
      setHasCheckpoint(runtime.hasReachedCheckpoint)
      setBiome(runtime.biome)
      setStageIntroBiome(runtime.stageIntroBiome)
      setProgress(Math.floor(ratio * 100))
      setAltitude(Math.round(ratio * 1000))
      setIsDizzy(runtime.dizzyRemainingMs > 0)
      setIsSlipping(runtime.slipSequence !== null)
      setGameState(runtime.state)
      setToast(runtime.message)
      setEventBanner(runtime.eventBanner)
    }

    const openStageIntro = (stageBiome: BiomeId, delayMs: number) => {
      runtime.state = 'stage_intro'
      runtime.stageIntroBiome = stageBiome
      if (introGuardTimer) window.clearTimeout(introGuardTimer)
      if (delayMs > 0) {
        stageIntroReadyRef.current = false
        setStageIntroReady(false)
        introGuardTimer = window.setTimeout(() => {
          stageIntroReadyRef.current = true
          setStageIntroReady(true)
        }, delayMs)
      } else {
        stageIntroReadyRef.current = true
        setStageIntroReady(true)
      }
      syncHud(true)
    }

    const rebuildWalls = () => {
      const m = runtime.metrics
      const stepH = Math.max(84, Math.round(96 * m.yScale))
      const needed = Math.ceil(m.height / stepH) + 2
      while (wallSegments.length < needed) {
        const g = new Graphics()
        wallLayer.addChild(g)
        wallSegments.push({ view: g, y: 0 })
      }
      wallSegments.forEach((seg, idx) => {
        seg.view.visible = idx < needed
        if (idx < needed) {
          seg.y = (idx - 1) * stepH
          seg.view.y = seg.y
          drawWallSegment(seg.view, m, runtime.biome, stepH)
        }
      })
    }

    const spawnPuffs = (x: number, y: number, count: number, spreadVx: number, upVy: number, tint = 0xfcfbf8) => {
      for (let i = 0; i < count; i += 1) {
        let puff = chalkPool.pop()
        if (!puff) {
          const g = new Graphics().circle(0, 0, 3.4).fill(0xffffff)
          chalkLayer.addChild(g)
          puff = { view: g, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.4, active: false }
        }
        puff.active = true
        puff.x = x + (Math.random() - 0.5) * 18 * runtime.metrics.unit
        puff.y = y + (Math.random() - 0.5) * 8 * runtime.metrics.unit
        puff.vx = (Math.random() - 0.5) * spreadVx * runtime.metrics.xScale
        puff.vy = (upVy + (Math.random() - 0.5) * 70) * runtime.metrics.yScale
        puff.life = 0
        puff.maxLife = 0.38 + Math.random() * 0.25
        puff.view.tint = tint
        puff.view.visible = true
        puff.view.scale.set(1)
        puff.view.alpha = 0.9
        puff.view.position.set(puff.x, puff.y)
        chalkPuffs.push(puff)
      }
    }

    const spawnChalk = (x: number, y: number, direction: -1 | 1) => {
      for (let i = 0; i < 4; i += 1) {
        let puff = chalkPool.pop()
        if (!puff) {
          const g = new Graphics().circle(0, 0, 3.2).fill(0xffffff)
          chalkLayer.addChild(g)
          puff = { view: g, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.4, active: false }
        }
        puff.active = true
        puff.x = x + (Math.random() - 0.5) * 14 * runtime.metrics.unit
        puff.y = y + 12 * runtime.metrics.unit
        puff.vx = (-direction * 45 + (Math.random() - 0.5) * 40) * runtime.metrics.xScale
        puff.vy = (60 + Math.random() * 65) * runtime.metrics.yScale
        puff.life = 0
        puff.maxLife = 0.34 + Math.random() * 0.16
        puff.view.tint = 0xfcfbf8
        puff.view.visible = true
        puff.view.scale.set(1)
        puff.view.alpha = 0.8
        puff.view.position.set(puff.x, puff.y)
        chalkPuffs.push(puff)
      }
    }

    const updateChalkAndSplash = (delta: number, scrollDeltaY: number) => {
      const seconds = delta / 1000
      for (let i = chalkPuffs.length - 1; i >= 0; i -= 1) {
        const puff = chalkPuffs[i]
        puff.life += seconds
        if (puff.life >= puff.maxLife) {
          puff.active = false
          puff.view.visible = false
          chalkPool.push(puff)
          chalkPuffs.splice(i, 1)
          continue
        }
        const progressRatio = puff.life / puff.maxLife
        puff.vy += 320 * runtime.metrics.yScale * seconds * (puff.view.tint === 0xfcfbf8 ? 0.15 : 1)
        puff.x += puff.vx * seconds
        puff.y += puff.vy * seconds + scrollDeltaY * 0.6
        puff.view.position.set(puff.x, puff.y)
        puff.view.scale.set(1 + progressRatio * 0.8)
        puff.view.alpha = 0.85 * (1 - progressRatio)
      }
    }

    const recycle = (entity: Entity) => {
      entity.active = false
      entity.view.visible = false
      entityPool.push(entity)
    }

    const recycleAll = () => {
      while (entities.length) recycle(entities.pop()!)
    }

    const acquire = (kind: EntityKind): Entity => {
      let entity = entityPool.pop()
      if (!entity) {
        const container = new Container()
        const graphics = new Graphics()
        container.addChild(graphics)
        entity = {
          view: container,
          graphics,
          kind,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: 0,
          spin: 0,
          active: false,
        }
      }
      entity.kind = kind
      entity.hazardVariant = undefined
      entity.active = true
      entity.view.visible = true
      entity.view.rotation = 0
      entity.view.scale.set(1, 1)
      entity.view.alpha = 1
      const layer = kind === 'hazard' ? hazardLayer : itemLayer
      if (entity.view.parent !== layer) layer.addChild(entity.view)
      entities.push(entity)
      return entity
    }

    const spawn = (kind: EntityKind) => {
      const m = runtime.metrics
      if (kind === 'hazard' && runtime.biome === 'summit') {
        const activeHazards = entities.filter((e) => e.kind === 'hazard')
        if (activeHazards.length >= 3) return
        const hasActiveBat = activeHazards.some((e) => e.hazardVariant === 'bat')
        const entity = acquire('hazard')

        if (!hasActiveBat && Math.random() < 0.42) {
          const fromLeft = Math.random() < 0.5
          entity.hazardVariant = 'bat'
          entity.x = fromLeft ? -26 * m.xScale : m.width + 26 * m.xScale
          entity.y = m.height * (0.24 + Math.random() * 0.34)
          entity.vx = (fromLeft ? 1 : -1) * 92 * m.xScale
          entity.vy = 0
          entity.spin = 0
          drawEntity(entity, runtime.biome, m.unit)
          entity.view.position.set(entity.x, entity.y)
          return
        }

        const margin = 40 * m.xScale
        entity.hazardVariant = 'meteor'
        entity.x = margin + Math.random() * Math.max(1, m.width - margin * 2)
        entity.y = -46 * m.yScale
        entity.vx = (Math.random() - 0.5) * 46 * m.xScale
        entity.vy = 138 * m.yScale
        entity.spin = 0
        drawEntity(entity, runtime.biome, m.unit)
        entity.view.position.set(entity.x, entity.y)
        entity.view.rotation = Math.atan2(-entity.vx, entity.vy)
        return
      }

      const margin = 38 * m.xScale
      const entity = acquire(kind)
      entity.x = margin + Math.random() * Math.max(1, m.width - margin * 2)
      entity.y = -42 * m.yScale
      entity.vx = (Math.random() - 0.5) * 32 * m.xScale
      entity.vy = (kind === 'hazard' ? 148 : 120) * m.yScale
      entity.spin = (Math.random() - 0.5) * (kind === 'hazard' ? 1.5 : 2.0)
      drawEntity(entity, runtime.biome, m.unit)
    }

    const message = (next: string, duration: number) => {
      runtime.message = next
      runtime.messageEndsAt = runtime.elapsed + duration
      syncHud(true)
    }

    const updatePlayerGraphic = () => {
      drawClimber(
        playerView,
        64 * runtime.metrics.unit,
        runtime.biome,
        runtime.player.armPose,
      )
    }

    const drawDizzyStars = () => {
      const u = runtime.metrics.unit
      dizzyStarsView.clear()
      dizzyStarsView.star(-12 * u, -38 * u, 4, 4.5 * u, 2 * u, 0).fill(0xfbbf24).stroke({ width: 1, color: 0x92400e })
      dizzyStarsView.star(12 * u, -36 * u, 4, 3.8 * u, 1.7 * u, 0.4).fill(0xfde68a).stroke({ width: 1, color: 0x92400e })
      dizzyStarsView.visible = false
    }

    const applyBiome = (next: BiomeId) => {
      runtime.biome = next
      drawBackdrop(backdrop, runtime.metrics, next)
      drawSea(seaView, runtime.metrics)
      seaView.visible = next === 'mallorca'
      rebuildWalls()
      updatePlayerGraphic()
      for (const particle of particles) {
        particle.tint =
          next === 'mallorca' ? 0xe0f2fe : next === 'alpine' ? 0xffffff : 0xfcd34d
      }
    }

    const damage = () => {
      if (runtime.elapsed < runtime.player.invulnerableUntil || runtime.state !== 'playing') return
      runtime.lives -= 1
      runtime.player.invulnerableUntil = runtime.elapsed + 850
      runtime.player.vy = -225 * runtime.metrics.yScale
      runtime.nextHeartAt = runtime.lives > 0 ? runtime.elapsed + 4500 : Infinity
      message('Watch your footing! ♥', 950)
      if (runtime.lives <= 0) runtime.state = 'gameover'
      syncHud(true)
    }

    const finish = () => {
      if (runtime.state !== 'playing') return
      runtime.state = 'victory'
      runtime.dizzyRemainingMs = 0
      runtime.message = null
      syncHud(true)
      finishTimer = window.setTimeout(() => {
        onCompleteRef.current({
          stars: runtime.stars,
        })
      }, 950)
    }

    const reset = (showBriefing = true) => {
      applyDifficulty(difficultyRef.current)
      recycleAll()
      runtime.elapsed = 0
      runtime.visualTime = 0
      runtime.lives = 3
      runtime.stars = 0
      runtime.biome = 'mallorca'
      runtime.seaY = runtime.metrics.height * 0.78
      runtime.seaRehideUntil = 0
      runtime.slipSequence = null
      runtime.slipTriggered = false
      runtime.dizzyRemainingMs = 0
      runtime.hasReachedCheckpoint = false
      runtime.stage2Shown = false
      runtime.stage3Started = false
      runtime.nextHazardAt = 1200
      runtime.nextStarAt = 2200
      runtime.nextHeartAt = Infinity
      runtime.eventEndsAt = 0
      runtime.eventWind = 0
      runtime.eventLift = 0
      runtime.freezeUntil = 0
      runtime.eventBanner = null
      runtime.postFreezeAction = null
      runtime.alpineEventTriggered = false
      runtime.summitEventTriggered = false
      runtime.message = null
      runtime.messageEndsAt = 0
      runtime.player = {
        x: runtime.metrics.width / 2,
        y: runtime.metrics.height * 0.56,
        vx: 0,
        vy: -240 * runtime.metrics.yScale,
        invulnerableUntil: 0,
        armPose: 1,
        hopBoostUntil: 0,
      }
      applyBiome('mallorca')
      seaView.position.set(0, runtime.seaY)
      playerLayer.rotation = 0
      playerLayer.scale.set(1, 1)
      playerLayer.alpha = 1
      playerLayer.position.set(runtime.player.x, runtime.player.y)
      if (showBriefing) {
        openStageIntro('mallorca', 0)
      } else {
        runtime.state = 'playing'
        syncHud(true)
      }
    }

    const resetToCheckpoint = () => {
      applyDifficulty(difficultyRef.current)
      recycleAll()
      runtime.state = 'playing'
      runtime.elapsed = runtime.summitStart
      runtime.lives = 3
      runtime.biome = 'summit'
      runtime.slipSequence = null
      runtime.dizzyRemainingMs = 0
      runtime.hasReachedCheckpoint = true
      runtime.stage2Shown = true
      runtime.stage3Started = true
      runtime.nextStarAt = runtime.summitStart + 1800
      runtime.nextHazardAt = runtime.summitStart + 1500
      runtime.nextHeartAt = Infinity
      runtime.eventEndsAt = 0
      runtime.eventWind = 0
      runtime.eventLift = 0
      runtime.freezeUntil = 0
      runtime.eventBanner = null
      runtime.postFreezeAction = null
      runtime.summitEventTriggered = false

      runtime.player = {
        x: runtime.metrics.width / 2,
        y: runtime.metrics.height * 0.56,
        vx: 0,
        vy: -220 * runtime.metrics.yScale,
        invulnerableUntil: runtime.summitStart + 800,
        armPose: 1,
        hopBoostUntil: 0,
      }
      applyBiome('summit')
      playerLayer.rotation = 0
      playerLayer.scale.set(1, 1)
      playerLayer.alpha = 1
      playerLayer.position.set(runtime.player.x, runtime.player.y)
      message('Back at Basecamp — climb on! ⛰️', 1400)
      syncHud(true)
    }

    const dismissIntro = () => {
      if (runtime.state !== 'stage_intro' || !stageIntroReadyRef.current) return
      runtime.state = 'playing'
      runtime.player.vy = -250 * runtime.metrics.yScale
      runtime.player.invulnerableUntil = runtime.elapsed + 650
      syncHud(true)
    }

    const layout = () => {
      if (!app) return
      const old = runtime.metrics
      const x = old.width ? runtime.player.x / old.width : 0.5
      const y = old.height ? runtime.player.y / old.height : 0.56
      runtime.metrics = createMetrics(Math.max(app.screen.width, 1), Math.max(app.screen.height, 1))
      const edge = 36 * runtime.metrics.unit
      runtime.player.x = Math.min(
        Math.max(x * runtime.metrics.width, edge),
        runtime.metrics.width - edge,
      )
      runtime.player.y = Math.min(
        Math.max(y * runtime.metrics.height, 58 * runtime.metrics.yScale),
        runtime.metrics.height - 34 * runtime.metrics.yScale,
      )
      drawBackdrop(backdrop, runtime.metrics, runtime.biome)
      drawSea(seaView, runtime.metrics)
      drawDizzyStars()
      rebuildWalls()
      updatePlayerGraphic()
      playerLayer.position.set(runtime.player.x, runtime.player.y)
      app.stage.hitArea = new Rectangle(0, 0, runtime.metrics.width, runtime.metrics.height)
    }

    const movePlayer = (delta: number) => {
      const m = runtime.metrics
      const player = runtime.player
      const seconds = delta / 1000
      const gravity = runtime.biome === 'alpine' ? 1.1 : runtime.biome === 'summit' ? 0.88 : 1
      const damping = runtime.biome === 'alpine' ? 0.97 : 0.948

      player.vy += (760 * gravity * m.yScale + runtime.eventLift) * seconds
      player.vx += (Math.sin(runtime.elapsed / 780) * 20 * m.xScale + runtime.eventWind) * seconds
      player.vx *= Math.pow(damping, delta / 16.67)
      player.x += player.vx * seconds
      player.y += player.vy * seconds

      const wallW = 19 * m.xScale
      const edge = wallW + 18 * m.unit
      if (player.x < edge) {
        player.x = edge
        player.vx = Math.abs(player.vx) * 0.42 + 65 * m.xScale
        if (DIFFICULTY_CONFIGS[runtime.difficulty].sideDamage) damage()
      }
      if (player.x > m.width - edge) {
        player.x = m.width - edge
        player.vx = -Math.abs(player.vx) * 0.42 - 65 * m.xScale
        if (DIFFICULTY_CONFIGS[runtime.difficulty].sideDamage) damage()
      }
      if (player.y < 42 * m.yScale) {
        player.y = 42 * m.yScale
        player.vy = Math.max(player.vy, 70 * m.yScale)
      }
      if (player.y > m.height - 32 * m.yScale) {
        player.y = m.height - 32 * m.yScale
        player.vy = -315 * m.yScale
        damage()
      }

      playerLayer.position.set(player.x, player.y)
      playerLayer.rotation = Math.max(-0.24, Math.min(0.24, player.vx / (650 * m.xScale)))
      const squash = runtime.elapsed < player.hopBoostUntil ? 1.07 : 1
      playerLayer.scale.set(1 / squash, squash)
      playerLayer.alpha =
        runtime.elapsed < player.invulnerableUntil && Math.floor(runtime.elapsed / 90) % 2 === 0 ? 0.32 : 1

      if (runtime.dizzyRemainingMs > 0) {
        dizzyStarsView.visible = true
        dizzyStarsView.position.set(Math.sin(runtime.visualTime * 0.008) * 6 * m.unit, Math.cos(runtime.visualTime * 0.008) * 2 * m.unit)
      } else {
        dizzyStarsView.visible = false
      }
    }

    const scrollWallsAndParticles = (scrollSpeedY: number, delta: number) => {
      const m = runtime.metrics
      const seconds = delta / 1000
      const stepH = Math.max(84, Math.round(96 * m.yScale))
      const activeSegs = wallSegments.filter((s) => s.view.visible)
      const totalSpan = activeSegs.length * stepH

      for (const seg of activeSegs) {
        seg.y += scrollSpeedY * seconds
        if (seg.y > m.height + stepH * 0.4) {
          seg.y -= totalSpan
        } else if (seg.y < -stepH * 1.4) {
          seg.y += totalSpan
        }
        seg.view.y = seg.y
      }

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]
        p.y += (scrollSpeedY * 0.32 + (i % 4) * 14 * m.yScale) * seconds
        p.x += Math.sin(runtime.visualTime / 600 + i) * 0.35 * m.xScale
        if (p.y > m.height + 10) {
          p.y = -8
          p.x = (i * 53 + runtime.visualTime / 19) % m.width
        } else if (p.y < -12) {
          p.y = m.height + 8
        }
      }

      updateChalkAndSplash(delta, scrollSpeedY * seconds)
    }

    const scrollWorld = (delta: number): number => {
      const m = runtime.metrics
      const baseSpeed = 88 * m.yScale
      const climbBoost =
        runtime.player.y < m.height * 0.46
          ? (m.height * 0.46 - runtime.player.y) * 2.1
          : 0
      const totalScrollSpeed = baseSpeed + climbBoost
      scrollWallsAndParticles(totalScrollSpeed, delta)

      // Update Mallorca sea position during first half of Stage 1
      if (runtime.biome === 'mallorca') {
        const seaOffY = m.height + 28
        if (runtime.elapsed < runtime.seaRehideUntil) {
          // Smoothly drop sea back down right after climbing back out of the water
          runtime.seaY = Math.min(seaOffY, runtime.seaY + 280 * m.yScale * (delta / 1000))
          seaView.visible = runtime.seaY < seaOffY
        } else if (!runtime.slipTriggered) {
          const seaProgress = Math.min(1, runtime.elapsed / (runtime.alpineStart * 0.5))
          const startY = m.height * 0.78
          runtime.seaY = startY + (seaOffY - startY) * seaProgress
          seaView.visible = seaProgress < 1
        } else {
          seaView.visible = false
        }
        const waveBob = Math.sin(runtime.visualTime / 380) * 3 * m.unit
        seaView.position.set(Math.sin(runtime.visualTime / 520) * 5 * m.xScale, runtime.seaY + waveBob)
      } else {
        seaView.visible = false
      }

      return climbBoost
    }

    const moveEntities = (delta: number, climbBoost: number) => {
      const seconds = delta / 1000
      const m = runtime.metrics
      const next: Entity[] = []

      for (const entity of entities) {
        if (entity.kind === 'hazard' && entity.hazardVariant === 'bat') {
          entity.x += entity.vx * seconds
          entity.y += Math.sin(runtime.visualTime * 0.005 + entity.x * 0.025) * 26 * m.yScale * seconds
          entity.view.position.set(entity.x, entity.y)
          entity.view.scale.y = 0.88 + Math.sin(runtime.visualTime * 0.018 + entity.x * 0.04) * 0.16
          entity.view.rotation = Math.sin(runtime.visualTime * 0.006) * 0.06
        } else if (entity.kind === 'hazard' && entity.hazardVariant === 'meteor') {
          entity.x += (entity.vx + runtime.eventWind * 0.15) * seconds
          entity.y += (entity.vy + climbBoost * 0.44) * seconds
          entity.view.position.set(entity.x, entity.y)
          entity.view.rotation = Math.atan2(-(entity.vx + runtime.eventWind * 0.15), entity.vy + climbBoost * 0.44)
        } else {
          entity.x += (entity.vx + runtime.eventWind * (entity.kind === 'hazard' ? 0.22 : 0.08)) * seconds
          entity.y += (entity.vy + climbBoost * 0.48) * seconds
          entity.view.position.set(entity.x, entity.y)
          entity.view.rotation += entity.spin * seconds
        }

        if (
          entity.y > m.height + 55 * m.yScale ||
          entity.x < -60 ||
          entity.x > m.width + 60
        ) {
          recycle(entity)
          continue
        }

        if (
          Math.hypot(runtime.player.x - entity.x, runtime.player.y - entity.y) <
          entity.radius + 22 * m.unit
        ) {
          if (entity.kind === 'hazard') damage()
          if (entity.kind === 'star') runtime.stars += 1
          if (entity.kind === 'heart' && runtime.lives < 3) {
            runtime.lives += 1
            runtime.nextHeartAt = runtime.elapsed + 16000
            message('Heart restored! ♥', 1000)
          }
          recycle(entity)
          continue
        }
        next.push(entity)
      }
      entities.length = 0
      entities.push(...next)
    }

    const updateSlipSequence = (delta: number) => {
      const slip = runtime.slipSequence
      if (!slip) return
      const m = runtime.metrics
      const seconds = delta / 1000
      slip.timerMs += delta

      if (slip.phase === 'freeze') {
        // Phase 1 (1.6s): Dramatic pause & comical wobble so player can read "OOPS! YOU SLIPPED!"
        scrollWallsAndParticles(0, delta)
        const wobbleX = Math.sin(slip.timerMs / 45) * 3.5 * m.unit
        playerLayer.position.set(slip.startX + wobbleX, slip.startY)
        playerLayer.rotation = Math.sin(slip.timerMs / 65) * 0.22

        if (slip.timerMs >= 1600) {
          slip.phase = 'falling'
          slip.timerMs = 0
          // Keep banner clear during fall or update subtitle
          runtime.eventBanner = {
            title: '💦 OOPS! YOU SLIPPED!',
            subtitle: 'Hold on—going down!',
            type: 'slip',
          }
          syncHud(true)
        }
        return
      }

      if (slip.phase === 'falling') {
        // Phase 2 (~2.2s): Fall down the cliff face first, then plunge into the rising Mediterranean sea
        const fallDuration = 2200
        const t = Math.min(1, slip.timerMs / fallDuration)
        const seaTarget = slip.seaTargetY
        const waterLineY = Math.max(seaTarget + 18 * m.unit, m.height * 0.78)

        // Smooth camera-relative fall curve:
        // First 55% of fall: drift toward center-mid while cliffs rush rapidly upward
        // Last 45% of fall: sea rises into view and climber plunges into the water
        const cliffScrollSpeed = -260 * m.yScale * (0.6 + t * 0.9)
        scrollWallsAndParticles(cliffScrollSpeed, delta)

        if (t < 0.55) {
          const k = t / 0.55
          const easeOut = 1 - Math.pow(1 - k, 2)
          const midY = Math.min(slip.startY, m.height * 0.44) + (m.height * 0.48 - Math.min(slip.startY, m.height * 0.44)) * easeOut
          runtime.player.y = slip.startY + (midY - slip.startY) * easeOut
          runtime.seaY = m.height + 28
          seaView.visible = false
        } else {
          const k = (t - 0.55) / 0.45
          const easeIn = k * k
          const midY = m.height * 0.48
          runtime.player.y = midY + (waterLineY - midY) * easeIn
          runtime.seaY = m.height + 28 + (seaTarget - (m.height + 28)) * k
          seaView.visible = true
          seaView.position.set(
            Math.sin(runtime.visualTime / 480) * 5 * m.xScale,
            runtime.seaY + Math.sin(runtime.visualTime / 320) * 3 * m.unit,
          )
        }

        playerLayer.position.set(runtime.player.x, runtime.player.y)
        playerLayer.rotation += 4.2 * seconds

        if (slip.timerMs >= fallDuration) {
          runtime.player.y = waterLineY
          runtime.seaY = seaTarget
          seaView.visible = true
          seaView.position.set(
            Math.sin(runtime.visualTime / 480) * 5 * m.xScale,
            runtime.seaY + Math.sin(runtime.visualTime / 320) * 3 * m.unit,
          )
          playerLayer.position.set(runtime.player.x, runtime.player.y)
          playerLayer.rotation = 0.15
          slip.phase = 'splash_pause'
          slip.timerMs = 0

          // Lose 1 heart unless already on the last heart
          if (runtime.lives > 1) {
            runtime.lives -= 1
            slip.savedLastHeart = false
          } else {
            slip.savedLastHeart = true
          }

          spawnPuffs(runtime.player.x, waterLineY - 6 * m.unit, 18, 220, -240, 0x9be7f2)
          spawnPuffs(runtime.player.x, waterLineY - 10 * m.unit, 12, 160, -180, 0xffffff)

          runtime.eventBanner = {
            title: "😵‍💫 YOU'RE DIZZY!",
            subtitle: slip.savedLastHeart
              ? 'Splash! Kept your last heart — vision blurs for 5s!'
              : 'Splash! -1 heart — feeling dizzy for 5s!',
            type: 'dizzy',
          }
          syncHud(true)
        }
        return
      }

      // Phase 3 (2.4s): Bob in the sea while reading "You're dizzy!"
      scrollWallsAndParticles(0, delta)
      const waterLineY = Math.max(slip.seaTargetY + 18 * m.unit, m.height * 0.78)
      playerLayer.position.set(
        runtime.player.x,
        waterLineY + Math.sin(slip.timerMs / 170) * 4 * m.unit,
      )
      seaView.position.set(
        Math.sin(runtime.visualTime / 480) * 5 * m.xScale,
        runtime.seaY + Math.sin(runtime.visualTime / 320) * 3 * m.unit,
      )

      if (slip.timerMs >= 2400) {
        // Recover back onto the cliff with 5s dizzy effect
        runtime.slipSequence = null
        runtime.eventBanner = null
        runtime.dizzyRemainingMs = 5000
        runtime.seaRehideUntil = runtime.elapsed + 1250
        runtime.player.x = m.width / 2
        runtime.player.y = m.height * 0.54
        runtime.player.vx = 0
        runtime.player.vy = -250 * m.yScale
        runtime.player.invulnerableUntil = runtime.elapsed + 1100
        runtime.nextHazardAt = runtime.elapsed + 1500
        playerLayer.rotation = 0
        playerLayer.position.set(runtime.player.x, runtime.player.y)
        message('Feeling dizzy... 😵‍💫', 1800)
        syncHud(true)
      }
    }

    const tick = (ticker: Ticker) => {
      if (runtime.state !== 'playing') return
      const delta = Math.min(ticker.deltaMS, 34)
      runtime.visualTime += delta

      // Handle Mallorca slip-into-water sequence
      if (runtime.slipSequence) {
        updateSlipSequence(delta)
        return
      }

      if (runtime.freezeUntil > runtime.elapsed) {
        runtime.elapsed += delta
        if (runtime.elapsed >= runtime.freezeUntil) {
          runtime.freezeUntil = 0
          runtime.eventBanner = null
          if (runtime.postFreezeAction) {
            const action = runtime.postFreezeAction
            runtime.postFreezeAction = null
            action()
          }
          syncHud(true)
        }
        syncHud()
        return
      }

      runtime.elapsed += delta

      if (runtime.dizzyRemainingMs > 0) {
        runtime.dizzyRemainingMs = Math.max(0, runtime.dizzyRemainingMs - delta)
      }

      // Trigger "Oops! You slipped!" right as the sea disappears & only sky is visible (~50% of Mallorca)
      const slipTriggerAt = Math.round(runtime.alpineStart * 0.51)
      if (
        runtime.biome === 'mallorca' &&
        !runtime.slipTriggered &&
        runtime.elapsed >= slipTriggerAt
      ) {
        runtime.slipTriggered = true
        runtime.eventWind = 0
        runtime.eventLift = 0
        recycleAll()
        runtime.slipSequence = {
          phase: 'freeze',
          timerMs: 0,
          startX: runtime.player.x,
          startY: runtime.player.y,
          seaTargetY: runtime.metrics.height * 0.76,
          savedLastHeart: false,
        }
        runtime.seaY = runtime.metrics.height + 24
        runtime.eventBanner = {
          title: '💦 OOPS! YOU SLIPPED!',
          subtitle: 'Lost grip high above the sea!',
          type: 'slip',
        }
        syncHud(true)
        return
      }

      // Stage 2 briefing mini-dialog when entering Alpine Cloudline
      if (runtime.elapsed >= runtime.alpineStart && !runtime.stage2Shown) {
        runtime.elapsed = runtime.alpineStart
        runtime.stage2Shown = true
        onBiomeReachedRef.current?.(2)
        runtime.dizzyRemainingMs = 0
        runtime.eventEndsAt = 0
        runtime.eventWind = 0
        runtime.eventLift = 0
        runtime.nextHazardAt = runtime.alpineStart + 1400
        recycleAll()
        applyBiome('alpine')
        runtime.player.x = runtime.metrics.width / 2
        runtime.player.y = runtime.metrics.height * 0.56
        runtime.player.vx = 0
        runtime.player.vy = 0
        playerLayer.position.set(runtime.player.x, runtime.player.y)
        openStageIntro('alpine', 420)
        return
      }

      // Stage 3 briefing mini-dialog + Basecamp Checkpoint when entering Twilight Summit
      if (runtime.elapsed >= runtime.summitStart && !runtime.stage3Started) {
        runtime.elapsed = runtime.summitStart
        runtime.stage3Started = true
        onBiomeReachedRef.current?.(3)
        runtime.hasReachedCheckpoint = true
        runtime.dizzyRemainingMs = 0
        runtime.lives = 3
        runtime.eventEndsAt = 0
        runtime.eventWind = 0
        runtime.eventLift = 0
        runtime.nextStarAt = runtime.summitStart + 1800
        runtime.nextHazardAt = runtime.summitStart + 1800
        runtime.nextHeartAt = Infinity
        recycleAll()
        applyBiome('summit')
        runtime.player.x = runtime.metrics.width / 2
        runtime.player.y = runtime.metrics.height * 0.56
        runtime.player.vx = 0
        runtime.player.vy = 0
        playerLayer.position.set(runtime.player.x, runtime.player.y)
        openStageIntro('summit', 420)
        return
      }

      if (runtime.elapsed >= runtime.totalDuration) {
        finish()
        return
      }

      const nextBiome = biomeAt(runtime.elapsed, runtime.difficulty).id
      if (nextBiome !== runtime.biome) applyBiome(nextBiome)
      if (runtime.eventEndsAt && runtime.elapsed >= runtime.eventEndsAt) {
        runtime.eventEndsAt = 0
        runtime.eventWind = 0
        runtime.eventLift = 0
      }

      // Event 2: Alpine Squall (~32s)
      if (!runtime.alpineEventTriggered && runtime.elapsed >= 32000 && runtime.elapsed < 44000) {
        runtime.alpineEventTriggered = true
        runtime.eventBanner = {
          title: '❄️ ALPINE SQUALL ❄️',
          subtitle: 'Strong snow gusts ahead — watch out for falling icicles!',
          type: 'squall',
        }
        runtime.freezeUntil = runtime.elapsed + 2400
        runtime.postFreezeAction = () => {
          const dir = Math.random() < 0.5 ? -1 : 1
          runtime.eventWind = dir * 150 * runtime.metrics.xScale * DIFFICULTY_CONFIGS[runtime.difficulty].eventWindMultiplier
          runtime.eventEndsAt = runtime.elapsed + 3800 * DIFFICULTY_CONFIGS[runtime.difficulty].eventDurationMultiplier
        }
        syncHud(true)
        return
      }

      // Event 3: Twilight Summit Ridge Updraft (~62s)
      if (!runtime.summitEventTriggered && runtime.elapsed >= 62000 && runtime.elapsed < 76000) {
        runtime.summitEventTriggered = true
        runtime.eventBanner = {
          title: '✨ TWILIGHT RIDGE UPDRAFT',
          subtitle: 'High-altitude breeze near the summit — keep hopping smoothly!',
          type: 'vibe',
        }
        runtime.freezeUntil = runtime.elapsed + 2400
        runtime.postFreezeAction = () => {
          const dir = Math.random() < 0.5 ? -1 : 1
          runtime.eventWind = dir * 165 * runtime.metrics.xScale * DIFFICULTY_CONFIGS[runtime.difficulty].eventWindMultiplier
          runtime.eventEndsAt = runtime.elapsed + 4000 * DIFFICULTY_CONFIGS[runtime.difficulty].eventDurationMultiplier
        }
        syncHud(true)
        return
      }

      if (runtime.elapsed >= runtime.nextHazardAt) {
        spawn('hazard')
        const base = runtime.biome === 'alpine' ? 1050 : runtime.biome === 'summit' ? 1480 : 1340
        const jitter = runtime.biome === 'summit' ? 540 : 480
        runtime.nextHazardAt =
          runtime.elapsed +
          (base + Math.random() * jitter) * DIFFICULTY_CONFIGS[runtime.difficulty].hazardIntervalMultiplier
      }

      if (runtime.elapsed >= runtime.nextStarAt) {
        spawn('star')
        runtime.nextStarAt = runtime.elapsed + 2500 + Math.random() * 850
      }

      if (runtime.lives < 3 && runtime.elapsed >= runtime.nextHeartAt) {
        spawn('heart')
        runtime.nextHeartAt = runtime.elapsed + 16000
      }

      movePlayer(delta)
      const climbBoost = scrollWorld(delta)
      moveEntities(delta, climbBoost)
      if (runtime.message && runtime.elapsed >= runtime.messageEndsAt) runtime.message = null
      syncHud()
    }

    const hop = (direction: -1 | 1) => {
      if (runtime.state !== 'playing' || runtime.slipSequence || runtime.freezeUntil > runtime.elapsed) return
      runtime.player.vy = -345 * runtime.metrics.yScale
      runtime.player.vx += direction * 165 * runtime.metrics.xScale
      runtime.player.armPose = direction
      runtime.player.hopBoostUntil = runtime.elapsed + 140
      updatePlayerGraphic()
      spawnChalk(runtime.player.x, runtime.player.y, direction)
    }

    const handlePointer = (x: number) => {
      if (runtime.state === 'stage_intro' || runtime.slipSequence) return
      if (runtime.state === 'gameover') {
        if (runtime.hasReachedCheckpoint) {
          resetToCheckpoint()
        } else {
          reset(true)
        }
        return
      }
      hop(x < runtime.metrics.width / 2 ? -1 : 1)
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!runtime.slipSequence) controlsRef.current?.pause()
        return
      }
      if (![' ', 'ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', 'Enter'].includes(event.key)) return
      event.preventDefault()

      if (runtime.state === 'stage_intro') {
        if (event.key === ' ' || event.key === 'Enter') {
          dismissIntro()
        }
        return
      }

      if (runtime.state === 'gameover') {
        if (runtime.hasReachedCheckpoint) {
          resetToCheckpoint()
        } else {
          reset(true)
        }
        return
      }
      if (runtime.state !== 'playing' || runtime.slipSequence || runtime.freezeUntil > runtime.elapsed) return

      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
        hop(-1)
      } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
        hop(1)
      } else {
        hop(runtime.player.armPose === 1 ? -1 : 1)
      }
    }

    controlsRef.current = {
      start: () => reset(true),
      startCheckpoint: resetToCheckpoint,
      dismissStageIntro: dismissIntro,
      pause: () => {
        if (runtime.slipSequence) return
        if (runtime.state === 'playing') runtime.state = 'paused'
        else if (runtime.state === 'paused') runtime.state = 'playing'
        syncHud(true)
      },
      hop,
    }

    const init = async () => {
      try {
        const nextApp = new Application()
        await nextApp.init({
          resizeTo: host,
          preference: 'webgl',
          antialias: true,
          autoDensity: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
          sharedTicker: false,
          backgroundAlpha: 1,
          eventFeatures: { move: false, globalMove: false, click: true, wheel: false },
        })
        if (disposed) {
          nextApp.destroy({ removeView: true, releaseGlobalResources: true }, { children: true, texture: true, textureSource: true })
          return
        }

        app = nextApp
        app.canvas.classList.add('climb-pixi-canvas')
        host.appendChild(app.canvas)
        app.stage.addChild(backdrop, particleLayer, wallLayer, itemLayer, hazardLayer, playerLayer, seaView, chalkLayer)
        playerLayer.addChild(playerView, dizzyStarsView)
        app.stage.eventMode = 'static'
        app.stage.interactiveChildren = false
        app.stage.on('pointerdown', (event: { global: { x: number } }) => handlePointer(event.global.x))

        for (let index = 0; index < 22; index += 1) {
          const particle = new Graphics().circle(0, 0, 1.5 + (index % 3)).fill({ color: 0xe0f2fe, alpha: 0.38 })
          particle.position.set((index * 47) % runtime.metrics.width, (index * 83) % runtime.metrics.height)
          particles.push(particle)
          particleLayer.addChild(particle)
        }

        layout()
        reset(true)
        tickerUpdate = tick
        app.ticker.add(tickerUpdate)
        resizeObserver = new ResizeObserver(() => {
          app?.resize()
          layout()
        })
        resizeObserver.observe(host)
        window.addEventListener('keydown', handleKey)
      } catch (initError) {
        console.error('Failed to start ClimbGame', initError)
        if (!disposed) setError(true)
      }
    }

    void init()
    return () => {
      disposed = true
      if (finishTimer) window.clearTimeout(finishTimer)
      if (introGuardTimer) window.clearTimeout(introGuardTimer)
      resizeObserver?.disconnect()
      window.removeEventListener('keydown', handleKey)
      controlsRef.current = null
      if (app) {
        if (tickerUpdate) app.ticker.remove(tickerUpdate)
        app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true, texture: true, textureSource: true })
      }
    }
  }, [])

  const biomes = getBiomesForDifficulty(difficulty)
  const stageLabel = biomes.find((item) => item.id === biome)?.label ?? biomes[0].label
  const activeBriefing = STAGE_BRIEFINGS[stageIntroBiome]

  return (
    <div className="climb-game-wrapper">
      <div className="game-top-bar">
        <div className="game-lives" aria-label={`Remaining lives: ${lives}`}>
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className={`game-heart ${index < lives ? 'heart-alive' : 'heart-lost'}`}>
              {index < lives ? '❤️' : '🖤'}
            </span>
          ))}
        </div>
        <span className="game-stage-pill">{stageLabel}</span>
        <button
          type="button"
          className="game-pause-btn"
          onClick={togglePause}
          disabled={gameState === 'stage_intro' || gameState === 'gameover' || gameState === 'victory' || isSlipping}
        >
          {gameState === 'paused' ? 'Resume' : 'Pause'}
        </button>
      </div>

      <div className="game-progress-wrapper">
        <span className="game-altitude-counter">{altitude}m</span>
        <div className="game-progress-bar">
          <div className="game-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="game-token-counter">★ {stars}</span>
        <span className="game-goal-icon" aria-hidden="true">⛰️</span>
      </div>

      <div className={`game-arena-container ${biome}`}>
        <div ref={hostRef} className={`climb-pixi-host ${isDizzy ? 'dizzy' : ''}`} aria-label="Climbing arena" />
        {toast && <div className="biome-toast">{toast}</div>}

        {eventBanner && (
          <div className="game-event-banner">
            <div className={`event-banner-card type-${eventBanner.type}`}>
              <span className="event-banner-title">{eventBanner.title}</span>
              <span className="event-banner-sub">{eventBanner.subtitle}</span>
            </div>
          </div>
        )}

        <div className="mobile-game-controls" aria-label="Touch controls">
          <button
            type="button"
            className="game-control game-control-left"
            aria-label="Hop left"
            onPointerDown={(event) => {
              event.preventDefault()
              controlsRef.current?.hop(-1)
            }}
          >
            ↖
          </button>
          <button
            type="button"
            className="game-control game-control-right"
            aria-label="Hop right"
            onPointerDown={(event) => {
              event.preventDefault()
              controlsRef.current?.hop(1)
            }}
          >
            ↗
          </button>
        </div>

        {error && (
          <div className="game-overlay">
            <div className="game-modal-card">
              <h3 className="modal-heading">Could not start climb</h3>
              <p className="modal-text">Please refresh the page and try again.</p>
            </div>
          </div>
        )}

        {gameState === 'stage_intro' && !error && (
          <div className="game-overlay stage-briefing-overlay">
            <div className="game-modal-card stage-briefing-card">
              <span className="checkpoint-badge">{activeBriefing.badge}</span>
              <h3 className="modal-heading">{activeBriefing.title}</h3>

              <div className="stage-briefing-box">
                <span className="stage-briefing-label">Watch out for</span>
                <ul className="stage-briefing-list">
                  {activeBriefing.watchOut.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <p className="modal-text stage-briefing-tip">{activeBriefing.tip}</p>

              <button
                type="button"
                className="game-primary-btn"
                disabled={!stageIntroReady}
                onClick={dismissStageIntro}
              >
                {activeBriefing.buttonLabel}
              </button>
            </div>
          </div>
        )}

        {gameState === 'paused' && (
          <div className="game-overlay">
            <div className="game-modal-card">
              <h3 className="modal-heading">Paused</h3>
              <p className="modal-text">Catch your breath before the next stretch.</p>
              <button type="button" className="game-primary-btn" onClick={togglePause}>
                Resume Climb
              </button>
            </div>
          </div>
        )}

        {gameState === 'gameover' && (
          <div className="game-overlay">
            <div className="game-modal-card">
              <h3 className="modal-heading">Climb Interrupted!</h3>
              <p className="modal-text">
                {hasCheckpoint
                  ? 'No worries — you can restart right from Basecamp Lookout with full hearts.'
                  : 'Grab floating hearts after taking a hit and keep climbing toward the summit.'}
              </p>
              <div className="game-difficulty-selector" aria-label="Change difficulty">
                <p className="game-difficulty-title">Difficulty</p>

                <div className="game-difficulty-options" role="group" aria-label="Difficulty level">
                  {(Object.keys(DIFFICULTY_CONFIGS) as Difficulty[]).map((key) => {
                    const config = DIFFICULTY_CONFIGS[key]
                    const selected = difficulty === key
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`game-difficulty-btn ${selected ? 'selected' : ''}`}
                        onClick={() => selectDifficulty(key)}
                        aria-pressed={selected}
                      >
                        <span className="game-difficulty-emoji" aria-hidden="true">{config.emoji}</span>
                        <span className="game-difficulty-label">{config.label}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="game-difficulty-selected-description" aria-live="polite">
                  <span className="game-difficulty-selected-icon" aria-hidden="true">
                    {DIFFICULTY_CONFIGS[difficulty].emoji}
                  </span>
                  <span>{DIFFICULTY_CONFIGS[difficulty].description}</span>
                </div>
              </div>

              {hasCheckpoint ? (
                <div className="modal-actions-column">
                  <button type="button" className="game-primary-btn" onClick={restartFromCheckpoint}>
                    Restart from Basecamp ⛰️
                  </button>
                  <button type="button" className="game-subtle-btn" onClick={startGame}>
                    Restart from Trailhead 🌊
                  </button>
                </div>
              ) : (
                <button type="button" className="game-primary-btn" onClick={startGame}>
                  Try Again
                </button>
              )}
            </div>
          </div>
        )}

        {gameState === 'victory' && (
          <div className="game-overlay">
            <div className="game-modal-card victory-card">
              <h3 className="modal-heading">Summit Reached! ⛰️</h3>
              <p className="modal-text">1000m climbed — wrapping up your climb...</p>
            </div>
          </div>
        )}
      </div>

      <div className="game-steering-hint">
        <span>Tap left / right to hop upward</span>
        <span>•</span>
        <span>Arrow keys or Space on desktop</span>
      </div>
    </div>
  )
}
