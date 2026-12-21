import { getCachedImage } from './imageCache'
import type { BattleCastMember, BattleTimelineStep, ResolvedBattleUnit } from './types'

const W = 320
const H = 240

export interface DrawOutcome {
  mode: 'prediction' | 'sim'
  hit: boolean
  damage: number
  hitRate?: number
  crit?: boolean
}

function drawFallbackMech(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipped: boolean,
  unit: ResolvedBattleUnit,
) {
  const w = 72
  const h = 48
  ctx.save()
  if (flipped) {
    ctx.translate(x + w, y)
    ctx.scale(-1, 1)
    ctx.fillStyle = '#2a3d55'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#7ab0d8'
    ctx.strokeRect(0, 0, w, h)
    ctx.fillStyle = '#cfe8ff'
    ctx.font = '8px sans-serif'
    ctx.fillText('无精灵图', 6, 16)
    ctx.fillText(`C#${unit.graphicIndex ?? '?'}`, 6, 28)
    const label = unit.unitName.length > 8 ? `${unit.unitName.slice(0, 8)}…` : unit.unitName
    ctx.fillText(label, 6, 40)
  } else {
    ctx.fillStyle = '#2a3d55'
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = '#7ab0d8'
    ctx.strokeRect(x, y, w, h)
    ctx.fillStyle = '#cfe8ff'
    ctx.font = '8px sans-serif'
    ctx.fillText('无精灵图', x + 6, y + 16)
    ctx.fillText(`C#${unit.graphicIndex ?? '?'}`, x + 6, y + 28)
    const label = unit.unitName.length > 8 ? `${unit.unitName.slice(0, 8)}…` : unit.unitName
    ctx.fillText(label, x + 6, y + 40)
  }
  ctx.restore()
}

function drawUnitFrame(
  ctx: CanvasRenderingContext2D,
  cast: BattleCastMember | null,
  unit: ResolvedBattleUnit,
  frameIndex: number,
  x: number,
  y: number,
  flipped: boolean,
) {
  const frameName = cast?.frames[frameIndex] ?? cast?.frames[0]
  const image = frameName ? getCachedImage(frameName) : undefined
  if (!cast || !image?.width) {
    drawFallbackMech(ctx, x, y, flipped, unit)
    return
  }
  if (flipped) {
    ctx.save()
    ctx.translate(x + image.width, y)
    ctx.scale(-1, 1)
    ctx.drawImage(image, 0, 0)
    ctx.restore()
  } else {
    ctx.drawImage(image, x, y)
  }
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  cast: BattleCastMember | null,
  x: number,
  y: number,
  pilotName: string,
  heuristic: boolean,
) {
  const face = cast ? getCachedImage(cast.face) : undefined
  if (face?.width) {
    ctx.drawImage(face, x, y)
    if (heuristic) {
      ctx.fillStyle = 'rgba(90,40,0,0.75)'
      ctx.fillRect(x, y + 32, 40, 8)
      ctx.fillStyle = '#ffd080'
      ctx.font = '6px sans-serif'
      ctx.fillText('推测', x + 2, y + 38)
    }
    return
  }
  ctx.fillStyle = '#1a2740'
  ctx.fillRect(x, y, 40, 40)
  ctx.strokeStyle = '#456'
  ctx.strokeRect(x, y, 40, 40)
  ctx.fillStyle = '#9ab'
  ctx.font = '7px sans-serif'
  ctx.fillText('无头像', x + 4, y + 18)
  const short = pilotName.length > 5 ? `${pilotName.slice(0, 5)}…` : pilotName
  ctx.fillText(short, x + 2, y + 30)
}

let impactFlashCount = 0

export function resetImpactCounter() {
  impactFlashCount = 0
}

export function drawBattleFrame(
  ctx: CanvasRenderingContext2D,
  step: BattleTimelineStep,
  attacker: ResolvedBattleUnit,
  defender: ResolvedBattleUnit,
  attackerCast: BattleCastMember | null,
  defenderCast: BattleCastMember | null,
  background: string,
  weaponName: string,
  outcome: DrawOutcome | null,
) {
  const bg = getCachedImage(background)
  ctx.clearRect(0, 0, W, H)
  if (bg?.width) {
    ctx.drawImage(bg, 0, 0)
  } else {
    ctx.fillStyle = '#203040'
    ctx.fillRect(0, 0, W, H)
  }

  ctx.fillStyle = 'rgba(90,40,0,0.85)'
  ctx.fillRect(0, 0, W, 18)
  ctx.fillStyle = '#ffd080'
  ctx.font = '10px sans-serif'
  ctx.fillText('再构振付 — 非原作 BTLTSR', 6, 12)

  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, H - 22, W, 22)
  ctx.fillStyle = '#bcd'
  ctx.font = '9px sans-serif'
  const weaponLine = `武装：${weaponName}`
  ctx.fillText(weaponLine.length > 42 ? `${weaponLine.slice(0, 42)}…` : weaponLine, 6, H - 8)

  drawUnitFrame(ctx, attackerCast, attacker, step.attacker_frame, step.attacker_x, 80, false)
  drawUnitFrame(ctx, defenderCast, defender, step.defender_frame, step.defender_x, 80, true)

  drawFace(ctx, attackerCast, 8, 196, attacker.pilotName, true)
  drawFace(ctx, defenderCast, 272, 196, defender.pilotName, true)

  if (step.fx === 'flash') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.fillRect(0, 0, W, H)
    impactFlashCount += 1
    if (outcome && impactFlashCount === 1) {
      ctx.font = 'bold 16px sans-serif'
      if (outcome.mode === 'sim') {
        ctx.fillStyle = outcome.hit ? '#ffec80' : '#ff9a9a'
        const label = outcome.hit ? `${outcome.damage}${outcome.crit ? ' 会心!' : ''}` : '未命中'
        ctx.fillText(label, outcome.hit ? 120 : 110, 120)
      } else {
        ctx.fillStyle = '#ffec80'
        ctx.fillText(`预测 ${outcome.damage}`, 104, 112)
        ctx.font = '10px sans-serif'
        ctx.fillStyle = '#cfe8ff'
        const rate = outcome.hitRate != null ? `命中率 ${outcome.hitRate}%` : '命中率 —'
        ctx.fillText(`${rate} · 若命中`, 96, 126)
      }
    }
  }

  ctx.fillStyle = 'rgba(11,16,32,0.35)'
  ctx.fillRect(W - 92, 20, 88, 14)
  ctx.fillStyle = '#8ad'
  ctx.font = '8px sans-serif'
  ctx.fillText('背景为占位图', W - 88, 30)
}

export const CANVAS_W = W
export const CANVAS_H = H