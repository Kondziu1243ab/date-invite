import { useCallback, useEffect, useRef, useState } from 'react'
import { Application, Rectangle, type Ticker } from 'pixi.js'
import {
  ClimbScene,
  createMetrics,
  type BiomeId,
  type EntityKind,
  type Metrics,
  type VisualEntity,
} from './game/graphics'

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

type SlipSequence = {
  phase: 'freeze' | 'falling' | 'splash_pause'
  timerMs: number
  startX: number
  startY: number
  seaTargetY: number
  rotation: number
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
    let scene: ClimbScene | null = null
    let finishTimer: number | null = null
    let introGuardTimer: number | null = null
    let resizeObserver: ResizeObserver | null = null
    let tickerUpdate: ((ticker: Ticker) => void) | null = null

    const entities: VisualEntity[] = []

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

    const recycleAll = () => {
      while (entities.length) {
        const entity = entities.pop()!
        scene?.recycleEntity(entity)
      }
    }

    const spawn = (kind: EntityKind) => {
      if (!scene) return
      const m = runtime.metrics

      if (kind === 'hazard' && runtime.biome === 'summit') {
        const activeHazards = entities.filter((e) => e.kind === 'hazard')
        if (activeHazards.length >= 2) return
        const hasActiveBat = activeHazards.some((e) => e.hazardVariant === 'bat')

        if (!hasActiveBat && Math.random() < 0.35) {
          const fromLeft = Math.random() < 0.5
          const entity = scene.acquireEntity('hazard', runtime.biome, 'bat', m.unit)
          entity.x = fromLeft ? -34 * m.xScale : m.width + 34 * m.xScale
          entity.y = m.height * (0.2 + Math.random() * 0.28)
          entity.vx = (fromLeft ? 1 : -1) * 72 * m.xScale
          entity.vy = 0
          entity.spin = 0
          entity.view.position.set(entity.x, entity.y)
          scene.spawnSideTelegraph(
            fromLeft ? -1 : 1,
            fromLeft ? 28 * m.xScale : m.width - 28 * m.xScale,
            entity.y,
            m.unit,
            0xc084fc,
          )
          entities.push(entity)
          return
        }

        const margin = 42 * m.xScale
        const entity = scene.acquireEntity('hazard', runtime.biome, 'meteor', m.unit)
        entity.x = margin + Math.random() * Math.max(1, m.width - margin * 2)
        entity.y = -48 * m.yScale
        entity.vx = (Math.random() - 0.5) * 34 * m.xScale
        entity.vy = 118 * m.yScale
        entity.spin = 0
        entity.view.position.set(entity.x, entity.y)
        entity.view.rotation = Math.atan2(-entity.vx, entity.vy)
        scene.spawnTelegraph(entity.x, m.unit, 0xf97316)
        entities.push(entity)
        return
      }

      const margin = 38 * m.xScale
      const entity = scene.acquireEntity(kind, runtime.biome, undefined, m.unit)
      entity.x = margin + Math.random() * Math.max(1, m.width - margin * 2)
      entity.y = -42 * m.yScale
      entity.vx = (Math.random() - 0.5) * 32 * m.xScale
      entity.vy = (kind === 'hazard' ? 148 : 120) * m.yScale
      entity.spin = (Math.random() - 0.5) * (kind === 'hazard' ? 1.5 : 2.0)
      entity.view.position.set(entity.x, entity.y)
      if (kind === 'hazard') {
        scene.spawnTelegraph(entity.x, m.unit, runtime.biome === 'alpine' ? 0x7dd3fc : 0xe5c6ae)
      }
      entities.push(entity)
    }

    const message = (next: string, duration: number) => {
      runtime.message = next
      runtime.messageEndsAt = runtime.elapsed + duration
      syncHud(true)
    }

    const applyBiome = (next: BiomeId, withFlash = false) => {
      runtime.biome = next
      scene?.applyBiome(next, runtime.metrics, withFlash)
      scene?.updateSea(runtime.seaY, runtime.visualTime, next === 'mallorca')
    }

    const syncClimberVisual = (delta: number, rotationOverride?: number) => {
      scene?.updateClimber(
        delta,
        {
          x: runtime.player.x,
          y: runtime.player.y,
          vx: runtime.player.vx,
          vy: runtime.player.vy,
          armPose: runtime.player.armPose,
          isHopping: runtime.elapsed < runtime.player.hopBoostUntil,
          isInvulnerable: runtime.elapsed < runtime.player.invulnerableUntil,
          isDizzy: runtime.dizzyRemainingMs > 0,
          isSlipping: runtime.slipSequence !== null,
          rotationOverride,
          windX: runtime.eventWind,
          visualTime: runtime.visualTime,
          elapsed: runtime.elapsed,
        },
        runtime.metrics.unit,
        runtime.metrics.xScale,
      )
    }

    const damage = () => {
      if (runtime.elapsed < runtime.player.invulnerableUntil || runtime.state !== 'playing') return
      runtime.lives -= 1
      runtime.player.invulnerableUntil = runtime.elapsed + 850
      runtime.player.vy = -225 * runtime.metrics.yScale
      runtime.nextHeartAt = runtime.lives > 0 ? runtime.elapsed + 4500 : Infinity
      scene?.triggerDamage(7.5)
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
      applyBiome('mallorca', false)
      syncClimberVisual(16)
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
      applyBiome('summit', false)
      syncClimberVisual(16)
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

    const layout = (nextWidth?: number, nextHeight?: number) => {
      if (!app || !scene) return
      const w = nextWidth ?? app.screen.width
      const h = nextHeight ?? app.screen.height
      const old = runtime.metrics
      const x = old.width ? runtime.player.x / old.width : 0.5
      const y = old.height ? runtime.player.y / old.height : 0.56
      runtime.metrics = createMetrics(Math.max(w, 1), Math.max(h, 1))
      const edge = 36 * runtime.metrics.unit
      runtime.player.x = Math.min(
        Math.max(x * runtime.metrics.width, edge),
        runtime.metrics.width - edge,
      )
      runtime.player.y = Math.min(
        Math.max(y * runtime.metrics.height, 58 * runtime.metrics.yScale),
        runtime.metrics.height - 34 * runtime.metrics.yScale,
      )
      scene.resize(runtime.biome, runtime.metrics)
      scene.updateSea(runtime.seaY, runtime.visualTime, runtime.biome === 'mallorca')
      syncClimberVisual(16)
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

      const wallW = 20 * m.xScale
      const edge = wallW + 18 * m.unit
      if (player.x < edge) {
        player.x = edge
        player.vx = Math.abs(player.vx) * 0.42 + 65 * m.xScale
        scene?.spawnChalk(edge - 8 * m.unit, player.y, -1)
        if (DIFFICULTY_CONFIGS[runtime.difficulty].sideDamage) damage()
      }
      if (player.x > m.width - edge) {
        player.x = m.width - edge
        player.vx = -Math.abs(player.vx) * 0.42 - 65 * m.xScale
        scene?.spawnChalk(m.width - edge + 8 * m.unit, player.y, 1)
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

      syncClimberVisual(delta)
    }

    const scrollWorld = (delta: number): number => {
      const m = runtime.metrics
      const baseSpeed = 88 * m.yScale
      const climbBoost =
        runtime.player.y < m.height * 0.46
          ? (m.height * 0.46 - runtime.player.y) * 2.1
          : 0
      const totalScrollSpeed = baseSpeed + climbBoost

      scene?.updateWorld(
        delta,
        totalScrollSpeed,
        runtime.visualTime,
        runtime.eventWind,
        runtime.dizzyRemainingMs > 0,
      )

      // Update Mallorca sea position during first half of Stage 1
      let seaVisible = false
      if (runtime.biome === 'mallorca') {
        const seaOffY = m.height + 28
        if (runtime.elapsed < runtime.seaRehideUntil) {
          runtime.seaY = Math.min(seaOffY, runtime.seaY + 280 * m.yScale * (delta / 1000))
          seaVisible = runtime.seaY < seaOffY
        } else if (!runtime.slipTriggered) {
          const seaProgress = Math.min(1, runtime.elapsed / (runtime.alpineStart * 0.5))
          const startY = m.height * 0.78
          runtime.seaY = startY + (seaOffY - startY) * seaProgress
          seaVisible = seaProgress < 1
        }
      }
      scene?.updateSea(runtime.seaY, runtime.visualTime, seaVisible)

      return climbBoost
    }

    const moveEntities = (delta: number, climbBoost: number) => {
      if (!scene) return
      const seconds = delta / 1000
      const m = runtime.metrics
      const next: VisualEntity[] = []

      for (const entity of entities) {
        if (entity.kind === 'hazard' && entity.hazardVariant === 'bat') {
          entity.x += entity.vx * seconds
          entity.y += Math.sin(runtime.visualTime * 0.005 + entity.x * 0.025) * 26 * m.yScale * seconds
          entity.view.position.set(entity.x, entity.y)
        } else if (entity.kind === 'hazard' && entity.hazardVariant === 'meteor') {
          entity.x += (entity.vx + runtime.eventWind * 0.15) * seconds
          entity.y += (entity.vy + climbBoost * 0.44) * seconds
          entity.view.position.set(entity.x, entity.y)
          entity.view.rotation = Math.atan2(-(entity.vx + runtime.eventWind * 0.15), entity.vy + climbBoost * 0.44)
          if (Math.random() < seconds * 14) {
            scene.spawnTrailMote(entity.x, entity.y - 10 * m.unit, 0xfbbf24)
          }
        } else {
          entity.x += (entity.vx + runtime.eventWind * (entity.kind === 'hazard' ? 0.22 : 0.08)) * seconds
          entity.y += (entity.vy + climbBoost * 0.48) * seconds
          entity.view.position.set(entity.x, entity.y)
          entity.view.rotation += entity.spin * seconds
          if (entity.kind === 'hazard' && runtime.biome === 'alpine' && Math.random() < seconds * 8) {
            scene.spawnTrailMote(entity.x, entity.y - 10 * m.unit, 0xe0f2fe)
          }
        }

        scene.updateEntityVisual(entity, delta, runtime.visualTime, m.unit)

        if (
          entity.y > m.height + 55 * m.yScale ||
          entity.x < -60 ||
          entity.x > m.width + 60
        ) {
          scene.recycleEntity(entity)
          continue
        }

        const playerRadius = entity.kind === 'hazard' ? 17 * m.unit : 23 * m.unit
        if (
          Math.hypot(runtime.player.x - entity.x, runtime.player.y - entity.y) <
          entity.radius + playerRadius
        ) {
          if (entity.kind === 'hazard') {
            damage()
          } else if (entity.kind === 'star') {
            runtime.stars += 1
            scene.spawnPickupBurst(entity.x, entity.y, 'star')
          } else if (entity.kind === 'heart') {
            if (runtime.lives < 3) {
              runtime.lives += 1
              runtime.nextHeartAt = runtime.elapsed + 16000
              message('Heart restored! ♥', 1000)
            }
            scene.spawnPickupBurst(entity.x, entity.y, 'heart')
          }
          scene.recycleEntity(entity)
          continue
        }
        next.push(entity)
      }
      entities.length = 0
      entities.push(...next)
    }

    const updateSlipSequence = (delta: number) => {
      const slip = runtime.slipSequence
      if (!slip || !scene) return
      const m = runtime.metrics
      const seconds = delta / 1000
      slip.timerMs += delta

      if (slip.phase === 'freeze') {
        const wobbleX = Math.sin(slip.timerMs / 45) * 3.5 * m.unit
        runtime.player.x = slip.startX + wobbleX
        runtime.player.y = slip.startY
        slip.rotation = Math.sin(slip.timerMs / 65) * 0.22

        scene.updateWorld(delta, 0, runtime.visualTime, 0, false)
        scene.updateSea(runtime.seaY, runtime.visualTime, false)
        syncClimberVisual(delta, slip.rotation)

        if (slip.timerMs >= 1600) {
          slip.phase = 'falling'
          slip.timerMs = 0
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
        const fallDuration = 2200
        const t = Math.min(1, slip.timerMs / fallDuration)
        const seaTarget = slip.seaTargetY
        const waterLineY = Math.max(seaTarget + 18 * m.unit, m.height * 0.78)
        const cliffScrollSpeed = -260 * m.yScale * (0.6 + t * 0.9)

        scene.updateWorld(delta, cliffScrollSpeed, runtime.visualTime, 0, false)

        let seaVisible = false
        if (t < 0.55) {
          const k = t / 0.55
          const easeOut = 1 - Math.pow(1 - k, 2)
          const midY = Math.min(slip.startY, m.height * 0.44) + (m.height * 0.48 - Math.min(slip.startY, m.height * 0.44)) * easeOut
          runtime.player.y = slip.startY + (midY - slip.startY) * easeOut
          runtime.seaY = m.height + 28
        } else {
          const k = (t - 0.55) / 0.45
          const easeIn = k * k
          const midY = m.height * 0.48
          runtime.player.y = midY + (waterLineY - midY) * easeIn
          runtime.seaY = m.height + 28 + (seaTarget - (m.height + 28)) * k
          seaVisible = true
        }

        slip.rotation += 4.2 * seconds
        scene.updateSea(runtime.seaY, runtime.visualTime, seaVisible)
        syncClimberVisual(delta, slip.rotation)

        if (slip.timerMs >= fallDuration) {
          runtime.player.y = waterLineY
          runtime.seaY = seaTarget
          slip.rotation = 0.15
          slip.phase = 'splash_pause'
          slip.timerMs = 0

          if (runtime.lives > 1) {
            runtime.lives -= 1
            slip.savedLastHeart = false
          } else {
            slip.savedLastHeart = true
          }

          scene.spawnSplash(runtime.player.x, waterLineY - 4 * m.unit)
          scene.addShake(8.5)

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

      const waterLineY = Math.max(slip.seaTargetY + 18 * m.unit, m.height * 0.78)
      runtime.player.y = waterLineY + Math.sin(slip.timerMs / 170) * 4 * m.unit
      scene.updateWorld(delta, 0, runtime.visualTime, 0, false)
      scene.updateSea(runtime.seaY, runtime.visualTime, true)
      syncClimberVisual(delta, 0.15)

      if (slip.timerMs >= 2400) {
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
        syncClimberVisual(delta, 0)
        message('Feeling dizzy... 😵‍💫', 1800)
        syncHud(true)
      }
    }

    const tick = (ticker: Ticker) => {
      if (runtime.state !== 'playing') {
        if (runtime.state === 'stage_intro') {
          const idleDelta = Math.min(ticker.deltaMS, 34)
          runtime.visualTime += idleDelta
          scene?.updateWorld(idleDelta, 18 * runtime.metrics.yScale, runtime.visualTime, 0, false)
          scene?.updateSea(runtime.seaY, runtime.visualTime, runtime.biome === 'mallorca')
        }
        return
      }
      const delta = Math.min(ticker.deltaMS, 34)
      runtime.visualTime += delta

      if (runtime.slipSequence) {
        updateSlipSequence(delta)
        return
      }

      if (runtime.freezeUntil > runtime.elapsed) {
        runtime.elapsed += delta
        scene?.updateWorld(delta, 0, runtime.visualTime, runtime.eventWind, runtime.dizzyRemainingMs > 0)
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
          rotation: 0,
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
        applyBiome('alpine', true)
        runtime.player.x = runtime.metrics.width / 2
        runtime.player.y = runtime.metrics.height * 0.56
        runtime.player.vx = 0
        runtime.player.vy = 0
        syncClimberVisual(16, 0)
        openStageIntro('alpine', 420)
        return
      }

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
        applyBiome('summit', true)
        runtime.player.x = runtime.metrics.width / 2
        runtime.player.y = runtime.metrics.height * 0.56
        runtime.player.vx = 0
        runtime.player.vy = 0
        syncClimberVisual(16, 0)
        openStageIntro('summit', 420)
        return
      }

      if (runtime.elapsed >= runtime.totalDuration) {
        finish()
        return
      }

      const nextBiome = biomeAt(runtime.elapsed, runtime.difficulty).id
      if (nextBiome !== runtime.biome) applyBiome(nextBiome, true)
      if (runtime.eventEndsAt && runtime.elapsed >= runtime.eventEndsAt) {
        runtime.eventEndsAt = 0
        runtime.eventWind = 0
        runtime.eventLift = 0
      }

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

      if (
        !runtime.summitEventTriggered &&
        runtime.elapsed >= runtime.summitStart + 10_000 &&
        runtime.elapsed < runtime.totalDuration - 8_000
      ) {
        runtime.summitEventTriggered = true
        runtime.eventBanner = {
          title: '✨ TWILIGHT RIDGE UPDRAFT',
          subtitle: 'High-altitude breeze near the summit — keep hopping smoothly!',
          type: 'vibe',
        }
        runtime.freezeUntil = runtime.elapsed + 2200
        runtime.postFreezeAction = () => {
          const dir = Math.random() < 0.5 ? -1 : 1
          runtime.eventWind = dir * 125 * runtime.metrics.xScale * DIFFICULTY_CONFIGS[runtime.difficulty].eventWindMultiplier
          runtime.eventEndsAt = runtime.elapsed + 3400 * DIFFICULTY_CONFIGS[runtime.difficulty].eventDurationMultiplier
        }
        syncHud(true)
        return
      }

      if (runtime.elapsed >= runtime.nextHazardAt) {
        spawn('hazard')
        const base = runtime.biome === 'alpine' ? 1100 : runtime.biome === 'summit' ? 1850 : 1340
        const jitter = runtime.biome === 'summit' ? 650 : 480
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
      scene?.spawnChalk(runtime.player.x, runtime.player.y, direction)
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

        scene = new ClimbScene(app, runtime.metrics)
        app.stage.eventMode = 'static'
        app.stage.interactiveChildren = false
        app.stage.on('pointerdown', (event: { global: { x: number } }) => handlePointer(event.global.x))

        app.renderer.on('resize', (width, height) => layout(width, height))
        layout(app.screen.width, app.screen.height)
        reset(true)

        tickerUpdate = tick
        app.ticker.add(tickerUpdate)

        resizeObserver = new ResizeObserver(() => {
          app?.queueResize()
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
      scene?.destroy()
      scene = null
      if (app) {
        if (tickerUpdate) app.ticker.remove(tickerUpdate)
        app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true })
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
          <span
            className="game-progress-dot"
            style={{ left: `${Math.min(98, Math.max(2, progress))}%` }}
            aria-hidden="true"
          />
        </div>
        <span key={stars} className="game-token-counter">★ {stars}</span>
        <span className="game-goal-icon" aria-hidden="true">⛰️</span>
      </div>

      <div className={`game-arena-container ${biome}`}>
        <div ref={hostRef} className="climb-pixi-host" aria-label="Climbing arena" />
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
