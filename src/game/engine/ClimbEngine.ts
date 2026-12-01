import { Application, Rectangle, type Ticker } from 'pixi.js'
import {
  biomeAt,
  DIFFICULTY_CONFIGS,
  PHYSICS,
  type Difficulty,
} from '../config'
import {
  ClimbScene,
  createMetrics,
  getWallWidth,
  type BiomeId,
  type VisualEntity,
} from '../graphics'
import { startSlipSequence, updateSlipSequence } from './slipSequence'
import { spawnEntity, updateEntities } from './spawner'
import type { ClimbEngineCallbacks, HudSnapshot, RuntimeState } from './types'

export class ClimbEngine {
  private readonly host: HTMLElement
  private readonly callbacks: ClimbEngineCallbacks
  private readonly entities: VisualEntity[] = []
  private readonly runtime: RuntimeState

  private app: Application | null = null
  private scene: ClimbScene | null = null
  private resizeObserver: ResizeObserver | null = null
  private tickerUpdate: ((ticker: Ticker) => void) | null = null
  private initPromise: Promise<void> | null = null
  private finishTimer: number | null = null
  private introGuardTimer: number | null = null
  private disposed = false
  private hasError = false

  constructor(
    host: HTMLElement,
    initialDifficulty: Difficulty,
    callbacks: ClimbEngineCallbacks,
  ) {
    this.host = host
    this.callbacks = callbacks

    const cfg = DIFFICULTY_CONFIGS[initialDifficulty]
    const metrics = createMetrics(Math.max(host.clientWidth, 1), Math.max(host.clientHeight, 1))

    this.runtime = {
      state: 'start',
      stageIntroBiome: 'mallorca',
      stageIntroReady: true,
      elapsed: 0,
      visualTime: 0,
      lives: PHYSICS.maxLives,
      stars: 0,
      biome: 'mallorca',
      player: {
        x: metrics.width / 2,
        y: metrics.height * 0.56,
        vx: 0,
        vy: 0,
        invulnerableUntil: 0,
        armPose: 1,
        hopBoostUntil: 0,
      },
      metrics,
      seaY: metrics.height * 0.78,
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
      difficulty: initialDifficulty,
      alpineStart: Math.round(cfg.summitStart * 0.48),
      summitStart: cfg.summitStart,
      totalDuration: cfg.totalDuration,
    }

    this.initPromise = this.init()
  }

  private async init(): Promise<void> {
    try {
      const nextApp = new Application()
      await nextApp.init({
        resizeTo: this.host,
        preference: 'webgl',
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        sharedTicker: false,
        backgroundAlpha: 1,
        eventFeatures: { move: false, globalMove: false, click: true, wheel: false },
      })

      if (this.disposed) {
        nextApp.destroy(
          { removeView: true, releaseGlobalResources: true },
          { children: true, texture: true, textureSource: true },
        )
        return
      }

      this.app = nextApp
      nextApp.canvas.classList.add('climb-pixi-canvas')
      this.host.appendChild(nextApp.canvas)

      this.scene = new ClimbScene(nextApp, this.runtime.metrics)
      nextApp.stage.eventMode = 'static'
      nextApp.stage.interactiveChildren = false
      nextApp.stage.on('pointerdown', (event: { global: { x: number } }) =>
        this.handlePointer(event.global.x),
      )

      nextApp.renderer.on('resize', (width, height) => this.layout(width, height))
      this.layout(nextApp.screen.width, nextApp.screen.height)
      this.resetToMenu()

      this.tickerUpdate = (ticker: Ticker) => this.tick(ticker)
      nextApp.ticker.add(this.tickerUpdate)

      this.resizeObserver = new ResizeObserver(() => {
        this.app?.queueResize()
      })
      this.resizeObserver.observe(this.host)
      window.addEventListener('keydown', this.handleKey)
    } catch (initError) {
      console.error('Failed to initialize ClimbEngine', initError)
      if (!this.disposed) {
        this.hasError = true
        this.syncHud(true)
      }
    }
  }

  public setDifficulty(nextDifficulty: Difficulty): void {
    const config = DIFFICULTY_CONFIGS[nextDifficulty]
    this.runtime.difficulty = nextDifficulty
    this.runtime.alpineStart = Math.round(config.summitStart * 0.48)
    this.runtime.summitStart = config.summitStart
    this.runtime.totalDuration = config.totalDuration
    this.syncHud(true)
  }

  public startGame(): void {
    if (this.finishTimer) {
      window.clearTimeout(this.finishTimer)
      this.finishTimer = null
    }
    this.resetRunState()
    this.runtime.state = 'playing'
    this.runtime.player.vy = -250 * this.runtime.metrics.yScale
    this.runtime.player.invulnerableUntil = 650
    this.showMessage('Stage 1: Mallorca Sea Cliff • 0m', 1800)
    this.syncHud(true)
  }

  public returnToMenu(): void {
    if (this.finishTimer) {
      window.clearTimeout(this.finishTimer)
      this.finishTimer = null
    }
    this.resetToMenu()
  }

  public restartFromCheckpoint(): void {
    if (this.finishTimer) {
      window.clearTimeout(this.finishTimer)
      this.finishTimer = null
    }
    this.setDifficulty(this.runtime.difficulty)
    this.recycleAll()

    const r = this.runtime
    r.state = 'playing'
    r.elapsed = r.summitStart
    r.lives = PHYSICS.maxLives
    r.biome = 'summit'
    r.slipSequence = null
    r.dizzyRemainingMs = 0
    r.hasReachedCheckpoint = true
    r.stage2Shown = true
    r.stage3Started = true
    r.nextStarAt = r.summitStart + 1800
    r.nextHazardAt = r.summitStart + 1500
    r.nextHeartAt = Infinity
    r.eventEndsAt = 0
    r.eventWind = 0
    r.eventLift = 0
    r.freezeUntil = 0
    r.eventBanner = null
    r.postFreezeAction = null
    r.summitEventTriggered = false

    r.player = {
      x: r.metrics.width / 2,
      y: r.metrics.height * 0.56,
      vx: 0,
      vy: -220 * r.metrics.yScale,
      invulnerableUntil: r.summitStart + 800,
      armPose: 1,
      hopBoostUntil: 0,
    }
    this.applyBiome('summit', false)
    this.syncClimberVisual(16)
    this.showMessage('Back at Basecamp — climb on! ⛰️', 1400)
    this.syncHud(true)
  }

  public dismissStageIntro(): void {
    if (this.runtime.state !== 'stage_intro' || !this.runtime.stageIntroReady) return
    this.runtime.state = 'playing'
    this.runtime.player.vy = -250 * this.runtime.metrics.yScale
    this.runtime.player.invulnerableUntil = this.runtime.elapsed + 650
    this.syncHud(true)
  }

  public togglePause(): void {
    if (this.runtime.slipSequence) return
    if (this.runtime.state === 'playing') {
      this.runtime.state = 'paused'
    } else if (this.runtime.state === 'paused') {
      this.runtime.state = 'playing'
    }
    this.syncHud(true)
  }

  public hop(direction: -1 | 1): void {
    const r = this.runtime
    if (r.state !== 'playing' || r.slipSequence || r.freezeUntil > r.elapsed) return
    r.player.vy = PHYSICS.hopVy * r.metrics.yScale
    r.player.vx += direction * PHYSICS.hopVx * r.metrics.xScale
    r.player.armPose = direction
    r.player.hopBoostUntil = r.elapsed + PHYSICS.hopBoostMs
    this.scene?.spawnChalk(r.player.x, r.player.y, direction)
  }

  private resetToMenu(): void {
    this.resetRunState()
    this.runtime.state = 'start'
    this.runtime.player.vy = 0
    this.syncClimberVisual(16)
    this.syncHud(true)
  }

  private resetRunState(): void {
    const r = this.runtime
    const cfg = DIFFICULTY_CONFIGS[r.difficulty]
    r.alpineStart = Math.round(cfg.summitStart * 0.48)
    r.summitStart = cfg.summitStart
    r.totalDuration = cfg.totalDuration

    this.recycleAll()
    r.elapsed = 0
    r.visualTime = 0
    r.lives = PHYSICS.maxLives
    r.stars = 0
    r.biome = 'mallorca'
    r.seaY = r.metrics.height * 0.78
    r.seaRehideUntil = 0
    r.slipSequence = null
    r.slipTriggered = false
    r.dizzyRemainingMs = 0
    r.hasReachedCheckpoint = false
    r.stage2Shown = false
    r.stage3Started = false
    r.nextHazardAt = 1200
    r.nextStarAt = 2200
    r.nextHeartAt = Infinity
    r.eventEndsAt = 0
    r.eventWind = 0
    r.eventLift = 0
    r.freezeUntil = 0
    r.eventBanner = null
    r.postFreezeAction = null
    r.alpineEventTriggered = false
    r.summitEventTriggered = false
    r.message = null
    r.messageEndsAt = 0
    r.player = {
      x: r.metrics.width / 2,
      y: r.metrics.height * 0.56,
      vx: 0,
      vy: -240 * r.metrics.yScale,
      invulnerableUntil: 0,
      armPose: 1,
      hopBoostUntil: 0,
    }
    this.applyBiome('mallorca', false)
    this.syncClimberVisual(16)
  }

  private syncHud(force = false): void {
    const r = this.runtime
    if (!force && r.elapsed - r.lastHudAt < 100) return
    r.lastHudAt = r.elapsed
    const ratio = Math.min(1, r.elapsed / r.totalDuration)

    const snapshot: HudSnapshot = {
      state: r.state,
      stageIntroBiome: r.stageIntroBiome,
      stageIntroReady: r.stageIntroReady,
      lives: r.lives,
      stars: r.stars,
      hasCheckpoint: r.hasReachedCheckpoint,
      biome: r.biome,
      progress: Math.floor(ratio * 100),
      altitude: Math.round(ratio * PHYSICS.maxAltitudeMeters),
      elapsedMs: r.elapsed,
      isSlipping: r.slipSequence !== null,
      toast: r.message,
      eventBanner: r.eventBanner,
      difficulty: r.difficulty,
      error: this.hasError,
    }

    this.callbacks.onHudChange(snapshot)
  }

  private openStageIntro(stageBiome: BiomeId, delayMs: number): void {
    this.runtime.state = 'stage_intro'
    this.runtime.stageIntroBiome = stageBiome
    if (this.introGuardTimer) window.clearTimeout(this.introGuardTimer)

    if (delayMs > 0) {
      this.runtime.stageIntroReady = false
      this.introGuardTimer = window.setTimeout(() => {
        this.runtime.stageIntroReady = true
        this.syncHud(true)
      }, delayMs)
    } else {
      this.runtime.stageIntroReady = true
    }
    this.syncHud(true)
  }

  private recycleAll = (): void => {
    while (this.entities.length) {
      const entity = this.entities.pop()!
      this.scene?.recycleEntity(entity)
    }
  }

  private showMessage = (next: string, duration: number): void => {
    this.runtime.message = next
    this.runtime.messageEndsAt = this.runtime.elapsed + duration
    this.syncHud(true)
  }

  private applyBiome(next: BiomeId, withFlash = false): void {
    this.runtime.biome = next
    this.scene?.applyBiome(next, this.runtime.metrics, withFlash)
    this.scene?.updateSea(this.runtime.seaY, this.runtime.visualTime, next === 'mallorca')
  }

  private syncClimberVisual = (delta: number, rotationOverride?: number): void => {
    const r = this.runtime
    this.scene?.updateClimber(
      delta,
      {
        x: r.player.x,
        y: r.player.y,
        vx: r.player.vx,
        vy: r.player.vy,
        armPose: r.player.armPose,
        isHopping: r.elapsed < r.player.hopBoostUntil,
        isInvulnerable: r.elapsed < r.player.invulnerableUntil,
        isDizzy: r.dizzyRemainingMs > 0,
        isSlipping: r.slipSequence !== null,
        rotationOverride,
        windX: r.eventWind,
        visualTime: r.visualTime,
        elapsed: r.elapsed,
      },
      r.metrics.unit,
      r.metrics.xScale,
    )
  }

  private applyDamage = (): void => {
    const r = this.runtime
    if (r.elapsed < r.player.invulnerableUntil || r.state !== 'playing') return
    r.lives -= 1
    r.player.invulnerableUntil = r.elapsed + PHYSICS.invulnerableMs
    r.player.vy = PHYSICS.hitVy * r.metrics.yScale
    r.nextHeartAt = r.lives > 0 ? r.elapsed + 4500 : Infinity
    this.scene?.triggerDamage(7.5)
    this.showMessage('Watch your footing! ♥', 950)

    if (r.lives <= 0) {
      r.state = 'gameover'
      const ratio = Math.min(1, r.elapsed / r.totalDuration)
      this.callbacks.onRunEnd?.({
        altitude: Math.round(ratio * PHYSICS.maxAltitudeMeters),
        stars: r.stars,
        elapsedMs: r.elapsed,
        livesRemaining: 0,
        victory: false,
        difficulty: r.difficulty,
      })
    }
    this.syncHud(true)
  }

  private finishVictory(): void {
    const r = this.runtime
    if (r.state !== 'playing') return
    r.state = 'victory'
    r.dizzyRemainingMs = 0
    r.message = null
    this.callbacks.onRunEnd?.({
      altitude: PHYSICS.maxAltitudeMeters,
      stars: r.stars,
      elapsedMs: r.totalDuration,
      livesRemaining: r.lives,
      victory: true,
      difficulty: r.difficulty,
    })
    this.syncHud(true)
  }

  private layout(nextWidth?: number, nextHeight?: number): void {
    if (!this.app || !this.scene) return
    const w = nextWidth ?? this.app.screen.width
    const h = nextHeight ?? this.app.screen.height
    const old = this.runtime.metrics
    const xFrac = old.width ? this.runtime.player.x / old.width : 0.5
    const yFrac = old.height ? this.runtime.player.y / old.height : 0.56

    this.runtime.metrics = createMetrics(Math.max(w, 1), Math.max(h, 1))
    const m = this.runtime.metrics
    const edge = getWallWidth(m) + 18 * m.unit

    this.runtime.player.x = Math.min(Math.max(xFrac * m.width, edge), m.width - edge)
    this.runtime.player.y = Math.min(
      Math.max(yFrac * m.height, 58 * m.yScale),
      m.height - 34 * m.yScale,
    )
    if (this.runtime.state === 'start') {
      this.runtime.seaY = m.height * 0.78
    }

    this.scene.resize(this.runtime.biome, m)
    this.scene.updateSea(
      this.runtime.seaY,
      this.runtime.visualTime,
      this.runtime.biome === 'mallorca',
    )
    this.syncClimberVisual(16)
    this.app.stage.hitArea = new Rectangle(0, 0, m.width, m.height)
  }

  private movePlayer(delta: number): void {
    const r = this.runtime
    const m = r.metrics
    const player = r.player
    const seconds = delta / 1000
    const gravity = r.biome === 'alpine' ? 1.1 : r.biome === 'summit' ? 0.88 : 1
    const damping = r.biome === 'alpine' ? 0.97 : 0.948

    player.vy += (PHYSICS.gravity * gravity * m.yScale + r.eventLift) * seconds
    player.vx += (Math.sin(r.elapsed / 780) * 20 * m.xScale + r.eventWind) * seconds
    player.vx *= Math.pow(damping, delta / 16.67)
    player.x += player.vx * seconds
    player.y += player.vy * seconds

    const wallW = getWallWidth(m)
    const edge = wallW + 18 * m.unit
    if (player.x < edge) {
      player.x = edge
      player.vx = Math.abs(player.vx) * 0.42 + 65 * m.xScale
      this.scene?.spawnChalk(edge - 8 * m.unit, player.y, -1)
      if (DIFFICULTY_CONFIGS[r.difficulty].sideDamage) this.applyDamage()
    }
    if (player.x > m.width - edge) {
      player.x = m.width - edge
      player.vx = -Math.abs(player.vx) * 0.42 - 65 * m.xScale
      this.scene?.spawnChalk(m.width - edge + 8 * m.unit, player.y, 1)
      if (DIFFICULTY_CONFIGS[r.difficulty].sideDamage) this.applyDamage()
    }
    if (player.y < 42 * m.yScale) {
      player.y = 42 * m.yScale
      player.vy = Math.max(player.vy, 70 * m.yScale)
    }
    if (player.y > m.height - 32 * m.yScale) {
      player.y = m.height - 32 * m.yScale
      player.vy = PHYSICS.floorBounceVy * m.yScale
      this.applyDamage()
    }

    this.syncClimberVisual(delta)
  }

  private scrollWorld(delta: number): number {
    const r = this.runtime
    const m = r.metrics
    const baseSpeed = PHYSICS.baseScrollSpeed * m.yScale
    const thresholdY = m.height * PHYSICS.climbBoostThreshold
    const climbBoost =
      r.player.y < thresholdY ? (thresholdY - r.player.y) * PHYSICS.climbBoostMultiplier : 0
    const totalScrollSpeed = baseSpeed + climbBoost

    this.scene?.updateWorld(delta, totalScrollSpeed, r.visualTime, r.eventWind, r.dizzyRemainingMs > 0)

    let seaVisible = false
    if (r.biome === 'mallorca') {
      const seaOffY = m.height + 28
      if (r.elapsed < r.seaRehideUntil) {
        r.seaY = Math.min(seaOffY, r.seaY + 280 * m.yScale * (delta / 1000))
        seaVisible = r.seaY < seaOffY
      } else if (!r.slipTriggered) {
        const seaProgress = Math.min(1, r.elapsed / (r.alpineStart * 0.5))
        const startY = m.height * 0.78
        r.seaY = startY + (seaOffY - startY) * seaProgress
        seaVisible = seaProgress < 1
      }
    }
    this.scene?.updateSea(r.seaY, r.visualTime, seaVisible)

    return climbBoost
  }

  private tick(ticker: Ticker): void {
    const r = this.runtime
    const delta = Math.min(ticker.deltaMS, 34)

    if (r.state === 'start' || r.state === 'stage_intro') {
      r.visualTime += delta
      if (r.state === 'start') {
        r.player.x = r.metrics.width / 2
        r.player.y = r.metrics.height * 0.56 + Math.sin(r.visualTime * 0.0025) * 6 * r.metrics.unit
        r.player.armPose = Math.sin(r.visualTime * 0.0014) >= 0 ? 1 : -1
        this.syncClimberVisual(delta, 0)
      }
      this.scene?.updateWorld(delta, 18 * r.metrics.yScale, r.visualTime, 0, false)
      this.scene?.updateSea(r.seaY, r.visualTime, r.biome === 'mallorca')
      return
    }

    if (r.state !== 'playing' || !this.scene) return

    r.visualTime += delta

    if (r.slipSequence) {
      updateSlipSequence(
        delta,
        this.scene,
        r,
        this.syncClimberVisual,
        this.showMessage,
        (force) => this.syncHud(force),
      )
      return
    }

    if (r.freezeUntil > r.elapsed) {
      r.elapsed += delta
      this.scene.updateWorld(delta, 0, r.visualTime, r.eventWind, r.dizzyRemainingMs > 0)
      if (r.elapsed >= r.freezeUntil) {
        r.freezeUntil = 0
        r.eventBanner = null
        if (r.postFreezeAction) {
          const action = r.postFreezeAction
          r.postFreezeAction = null
          action()
        }
        this.syncHud(true)
      }
      this.syncHud()
      return
    }

    r.elapsed += delta

    if (r.dizzyRemainingMs > 0) {
      r.dizzyRemainingMs = Math.max(0, r.dizzyRemainingMs - delta)
    }

    const slipTriggerAt = Math.round(r.alpineStart * 0.51)
    if (r.biome === 'mallorca' && !r.slipTriggered && r.elapsed >= slipTriggerAt) {
      startSlipSequence(
        this.scene,
        r,
        this.entities,
        this.recycleAll,
        (force) => this.syncHud(force),
      )
      return
    }

    if (r.elapsed >= r.alpineStart && !r.stage2Shown) {
      r.elapsed = r.alpineStart
      r.stage2Shown = true
      r.dizzyRemainingMs = 0
      r.eventEndsAt = 0
      r.eventWind = 0
      r.eventLift = 0
      r.nextHazardAt = r.alpineStart + 1400
      this.recycleAll()
      this.applyBiome('alpine', true)
      r.player.x = r.metrics.width / 2
      r.player.y = r.metrics.height * 0.56
      r.player.vx = 0
      r.player.vy = 0
      this.syncClimberVisual(16, 0)
      this.openStageIntro('alpine', 420)
      return
    }

    if (r.elapsed >= r.summitStart && !r.stage3Started) {
      r.elapsed = r.summitStart
      r.stage3Started = true
      r.hasReachedCheckpoint = true
      r.dizzyRemainingMs = 0
      r.lives = PHYSICS.maxLives
      r.eventEndsAt = 0
      r.eventWind = 0
      r.eventLift = 0
      r.nextStarAt = r.summitStart + 1800
      r.nextHazardAt = r.summitStart + 1800
      r.nextHeartAt = Infinity
      this.recycleAll()
      this.applyBiome('summit', true)
      r.player.x = r.metrics.width / 2
      r.player.y = r.metrics.height * 0.56
      r.player.vx = 0
      r.player.vy = 0
      this.syncClimberVisual(16, 0)
      this.openStageIntro('summit', 420)
      return
    }

    if (r.elapsed >= r.totalDuration) {
      this.finishVictory()
      return
    }

    const nextBiome = biomeAt(r.elapsed, r.difficulty).id
    if (nextBiome !== r.biome) this.applyBiome(nextBiome, true)

    if (r.eventEndsAt && r.elapsed >= r.eventEndsAt) {
      r.eventEndsAt = 0
      r.eventWind = 0
      r.eventLift = 0
    }

    if (!r.alpineEventTriggered && r.elapsed >= 32_000 && r.elapsed < 44_000) {
      r.alpineEventTriggered = true
      r.eventBanner = {
        title: '❄️ ALPINE SQUALL ❄️',
        subtitle: 'Strong snow gusts ahead — watch out for falling icicles!',
        type: 'squall',
      }
      r.freezeUntil = r.elapsed + 2400
      r.postFreezeAction = () => {
        const dir = Math.random() < 0.5 ? -1 : 1
        const cfg = DIFFICULTY_CONFIGS[r.difficulty]
        r.eventWind = dir * 150 * r.metrics.xScale * cfg.eventWindMultiplier
        r.eventEndsAt = r.elapsed + 3800 * cfg.eventDurationMultiplier
      }
      this.syncHud(true)
      return
    }

    if (
      !r.summitEventTriggered &&
      r.elapsed >= r.summitStart + 10_000 &&
      r.elapsed < r.totalDuration - 8_000
    ) {
      r.summitEventTriggered = true
      r.eventBanner = {
        title: '✨ TWILIGHT RIDGE UPDRAFT',
        subtitle: 'High-altitude breeze near the summit — keep hopping smoothly!',
        type: 'vibe',
      }
      r.freezeUntil = r.elapsed + 2200
      r.postFreezeAction = () => {
        const dir = Math.random() < 0.5 ? -1 : 1
        const cfg = DIFFICULTY_CONFIGS[r.difficulty]
        r.eventWind = dir * 125 * r.metrics.xScale * cfg.eventWindMultiplier
        r.eventEndsAt = r.elapsed + 3400 * cfg.eventDurationMultiplier
      }
      this.syncHud(true)
      return
    }

    const widthDensityFactor = Math.min(1.45, Math.max(1, r.metrics.width / 700))

    if (r.elapsed >= r.nextHazardAt) {
      spawnEntity(this.scene, r, this.entities, 'hazard')
      const base = r.biome === 'alpine' ? 1100 : r.biome === 'summit' ? 1850 : 1340
      const jitter = r.biome === 'summit' ? 650 : 480
      r.nextHazardAt =
        r.elapsed +
        ((base + Math.random() * jitter) *
          DIFFICULTY_CONFIGS[r.difficulty].hazardIntervalMultiplier) /
          widthDensityFactor
    }

    if (r.elapsed >= r.nextStarAt) {
      spawnEntity(this.scene, r, this.entities, 'star')
      r.nextStarAt = r.elapsed + (2500 + Math.random() * 850) / widthDensityFactor
    }

    if (r.lives < PHYSICS.maxLives && r.elapsed >= r.nextHeartAt) {
      spawnEntity(this.scene, r, this.entities, 'heart')
      r.nextHeartAt = r.elapsed + 16_000
    }

    this.movePlayer(delta)
    const climbBoost = this.scrollWorld(delta)
    updateEntities(
      delta,
      climbBoost,
      this.scene,
      r,
      this.entities,
      this.applyDamage,
      this.showMessage,
    )
    if (r.message && r.elapsed >= r.messageEndsAt) r.message = null
    this.syncHud()
  }

  private handlePointer(x: number): void {
    const r = this.runtime
    if (r.state === 'start' || r.state === 'stage_intro' || r.state === 'paused' || r.state === 'victory' || r.slipSequence) {
      return
    }
    if (r.state === 'gameover') {
      if (r.hasReachedCheckpoint) this.restartFromCheckpoint()
      else this.startGame()
      return
    }
    this.hop(x < r.metrics.width / 2 ? -1 : 1)
  }

  private handleKey = (event: KeyboardEvent): void => {
    const r = this.runtime

    if (event.key === 'Escape') {
      if (!r.slipSequence && (r.state === 'playing' || r.state === 'paused')) {
        this.togglePause()
      }
      return
    }

    if (r.state !== 'playing' && event.target instanceof HTMLElement && event.target.closest('button')) {
      return
    }

    if (![' ', 'ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', 'Enter'].includes(event.key)) {
      return
    }
    event.preventDefault()

    if (r.state === 'start') {
      if (event.key === ' ' || event.key === 'Enter') {
        this.startGame()
      }
      return
    }

    if (r.state === 'stage_intro') {
      if (event.key === ' ' || event.key === 'Enter') {
        this.dismissStageIntro()
      }
      return
    }

    if (r.state === 'gameover') {
      if (event.key === ' ' || event.key === 'Enter') {
        if (r.hasReachedCheckpoint) this.restartFromCheckpoint()
        else this.startGame()
      }
      return
    }

    if (r.state !== 'playing' || r.slipSequence || r.freezeUntil > r.elapsed) return

    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
      this.hop(-1)
    } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
      this.hop(1)
    } else {
      this.hop(r.player.armPose === 1 ? -1 : 1)
    }
  }

  public destroy(): void {
    this.disposed = true
    if (this.finishTimer) window.clearTimeout(this.finishTimer)
    if (this.introGuardTimer) window.clearTimeout(this.introGuardTimer)
    this.resizeObserver?.disconnect()
    window.removeEventListener('keydown', this.handleKey)

    const teardownApp = () => {
      this.scene?.destroy()
      this.scene = null
      if (this.app) {
        if (this.tickerUpdate) this.app.ticker.remove(this.tickerUpdate)
        this.app.destroy(
          { removeView: true, releaseGlobalResources: true },
          { children: true },
        )
        this.app = null
      }
    }

    if (this.initPromise) {
      void this.initPromise.then(teardownApp)
    } else {
      teardownApp()
    }
  }
}
