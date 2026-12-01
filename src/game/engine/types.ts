import type { Difficulty } from '../config'
import type { BiomeId, Metrics } from '../graphics'

export type GameState = 'start' | 'stage_intro' | 'playing' | 'paused' | 'gameover' | 'victory'

export type EventBanner = {
  title: string
  subtitle: string
  type: 'slip' | 'dizzy' | 'squall' | 'vibe'
}

export type SlipSequence = {
  phase: 'freeze' | 'falling' | 'splash_pause'
  timerMs: number
  startX: number
  startY: number
  seaTargetY: number
  rotation: number
  savedLastHeart: boolean
}

export type PlayerState = {
  x: number
  y: number
  vx: number
  vy: number
  invulnerableUntil: number
  armPose: -1 | 1
  hopBoostUntil: number
}

export type RuntimeState = {
  state: GameState
  stageIntroBiome: BiomeId
  stageIntroReady: boolean
  elapsed: number
  visualTime: number
  lives: number
  stars: number
  biome: BiomeId
  player: PlayerState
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

export type HudSnapshot = {
  state: GameState
  stageIntroBiome: BiomeId
  stageIntroReady: boolean
  lives: number
  stars: number
  hasCheckpoint: boolean
  biome: BiomeId
  progress: number
  altitude: number
  elapsedMs: number
  isSlipping: boolean
  toast: string | null
  eventBanner: EventBanner | null
  difficulty: Difficulty
  error: boolean
}

export type RunSummary = {
  altitude: number
  stars: number
  elapsedMs: number
  livesRemaining: number
  victory: boolean
  difficulty: Difficulty
}

export type ClimbEngineCallbacks = {
  onHudChange: (snapshot: HudSnapshot) => void
  onRunEnd?: (summary: RunSummary) => void
}
