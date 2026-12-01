import { getWallWidth, type ClimbScene, type EntityKind, type VisualEntity } from '../graphics'
import { PHYSICS } from '../config'
import type { RuntimeState } from './types'

export function spawnEntity(
  scene: ClimbScene,
  runtime: RuntimeState,
  entities: VisualEntity[],
  kind: EntityKind,
): void {
  const m = runtime.metrics
  const wallW = getWallWidth(m)

  if (kind === 'hazard' && runtime.biome === 'summit') {
    const activeHazards = entities.filter((e) => e.kind === 'hazard')
    const maxSummitHazards = m.width > 900 ? 3 : 2
    if (activeHazards.length >= maxSummitHazards) return
    const hasActiveBat = activeHazards.some((e) => e.hazardVariant === 'bat')

    if (!hasActiveBat && Math.random() < 0.35) {
      const fromLeft = Math.random() < 0.5
      const entity = scene.acquireEntity('hazard', runtime.biome, 'bat', m.unit)
      entity.x = fromLeft ? -34 * m.unit : m.width + 34 * m.unit
      entity.y = m.height * (0.2 + Math.random() * 0.28)
      entity.vx = (fromLeft ? 1 : -1) * 72 * m.xScale
      entity.vy = 0
      entity.spin = 0
      entity.view.position.set(entity.x, entity.y)
      scene.spawnSideTelegraph(
        fromLeft ? -1 : 1,
        fromLeft ? wallW + 12 * m.unit : m.width - wallW - 12 * m.unit,
        entity.y,
        m.unit,
        0xc084fc,
      )
      entities.push(entity)
      return
    }

    const margin = wallW + 22 * m.unit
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

  const margin = wallW + 18 * m.unit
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

export function updateEntities(
  delta: number,
  climbBoost: number,
  scene: ClimbScene,
  runtime: RuntimeState,
  entities: VisualEntity[],
  onDamage: () => void,
  onMessage: (next: string, duration: number) => void,
): void {
  const seconds = delta / 1000
  const m = runtime.metrics
  const horizontalCull = 80 * Math.max(m.xScale, m.unit)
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
      entity.view.rotation = Math.atan2(
        -(entity.vx + runtime.eventWind * 0.15),
        entity.vy + climbBoost * 0.44,
      )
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
      entity.x < -horizontalCull ||
      entity.x > m.width + horizontalCull
    ) {
      scene.recycleEntity(entity)
      continue
    }

    const playerRadius = (entity.kind === 'hazard' ? 17 : 23) * m.unit
    if (
      Math.hypot(runtime.player.x - entity.x, runtime.player.y - entity.y) <
      entity.radius + playerRadius
    ) {
      if (entity.kind === 'hazard') {
        onDamage()
      } else if (entity.kind === 'star') {
        runtime.stars += 1
        scene.spawnPickupBurst(entity.x, entity.y, 'star')
      } else if (entity.kind === 'heart') {
        if (runtime.lives < PHYSICS.maxLives) {
          runtime.lives += 1
          runtime.nextHeartAt = runtime.elapsed + 16_000
          onMessage('Heart restored! ♥', 1000)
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
