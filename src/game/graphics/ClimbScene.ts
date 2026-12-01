import { Container, type Application } from 'pixi.js'
import { BackdropRenderer } from './backdrop'
import { ClimberRig, type ClimberUpdateState } from './climber'
import { EntityVisuals, type VisualEntity } from './entities'
import { SeaRenderer } from './sea'
import { createGameTextures, type GameTextures } from './textures'
import type { BiomeId, EntityKind, HazardVariant, Metrics } from './types'
import { VfxSystem } from './vfx'
import { WallRenderer } from './walls'

export class ClimbScene {
  public readonly worldContainer = new Container()

  private readonly textures: GameTextures
  private readonly backdrop: BackdropRenderer
  private readonly walls: WallRenderer
  private readonly climber: ClimberRig
  private readonly entities: EntityVisuals
  private readonly sea: SeaRenderer
  private readonly vfx: VfxSystem

  constructor(app: Application, initialMetrics: Metrics) {
    this.textures = createGameTextures(app.renderer)
    this.backdrop = new BackdropRenderer(this.textures, initialMetrics)
    this.walls = new WallRenderer(initialMetrics)
    this.climber = new ClimberRig(this.textures)
    this.entities = new EntityVisuals(this.textures)
    this.sea = new SeaRenderer(initialMetrics)
    this.vfx = new VfxSystem(this.textures, this.worldContainer, initialMetrics)

    this.worldContainer.addChild(
      this.backdrop.view,
      this.vfx.ambientLayer,
      this.walls.view,
      this.entities.itemLayer,
      this.entities.hazardLayer,
      this.climber.view,
      this.sea.view,
      this.vfx.fxLayer,
      this.entities.telegraphLayer,
      this.vfx.overlayLayer,
    )

    app.stage.addChild(this.worldContainer)
  }

  public applyBiome(biome: BiomeId, metrics: Metrics, withTransitionFlash = false): void {
    this.backdrop.apply(biome, metrics, withTransitionFlash)
    this.walls.rebuild(biome, metrics)
    this.climber.applyBiome(biome)
    this.vfx.applyBiome(biome)
  }

  public resize(biome: BiomeId, metrics: Metrics): void {
    this.backdrop.apply(biome, metrics, false)
    this.walls.rebuild(biome, metrics)
    this.sea.rebuild(metrics)
    this.climber.setUnit(metrics.unit)
    this.vfx.resize(metrics)
  }

  public updateWorld(
    deltaMs: number,
    scrollSpeedY: number,
    visualTime: number,
    windX: number,
    isDizzy: boolean,
  ): void {
    this.backdrop.update(deltaMs, scrollSpeedY, visualTime, windX)
    this.walls.scroll(scrollSpeedY, deltaMs)
    this.vfx.update(deltaMs, scrollSpeedY, visualTime, windX, isDizzy)
    this.entities.updateTelegraphs(deltaMs)
  }

  public updateClimber(
    deltaMs: number,
    state: ClimberUpdateState,
    unit: number,
    xScale: number,
  ): void {
    this.climber.update(deltaMs, state, unit, xScale)
  }

  public updateSea(seaY: number, visualTime: number, visible: boolean): void {
    this.sea.update(seaY, visualTime, visible)
  }

  public spawnChalk(x: number, y: number, direction: -1 | 1): void {
    this.vfx.spawnChalk(x, y, direction)
  }

  public spawnSplash(x: number, y: number): void {
    this.vfx.spawnSplash(x, y)
  }

  public spawnPickupBurst(x: number, y: number, kind: 'star' | 'heart'): void {
    this.vfx.spawnPickupBurst(x, y, kind)
  }

  public spawnTrailMote(x: number, y: number, tint: number): void {
    this.vfx.spawnTrailMote(x, y, tint)
  }

  public triggerDamage(shakeStrength = 7): void {
    this.climber.triggerDamageFlash()
    this.vfx.addShake(shakeStrength)
  }

  public addShake(shakeStrength: number): void {
    this.vfx.addShake(shakeStrength)
  }

  public acquireEntity(
    kind: EntityKind,
    biome: BiomeId,
    hazardVariant: HazardVariant | undefined,
    unit: number,
  ): VisualEntity {
    return this.entities.acquire(kind, biome, hazardVariant, unit)
  }

  public updateEntityVisual(entity: VisualEntity, deltaMs: number, visualTime: number, unit: number): void {
    this.entities.updateVisual(entity, deltaMs, visualTime, unit)
  }

  public spawnTelegraph(x: number, unit: number, tint?: number): void {
    this.entities.spawnTelegraph(x, unit, tint)
  }

  public spawnSideTelegraph(side: -1 | 1, edgeX: number, y: number, unit: number, tint?: number): void {
    this.entities.spawnSideTelegraph(side, edgeX, y, unit, tint)
  }

  public recycleEntity(entity: VisualEntity): void {
    this.entities.recycle(entity)
  }

  public destroy(): void {
    this.backdrop.destroy()
    this.walls.destroy()
    this.climber.destroy()
    this.entities.destroy()
    this.sea.destroy()
    this.vfx.destroy()
    this.textures.destroy()
    this.worldContainer.destroy({ children: true })
  }
}
