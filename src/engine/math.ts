import type { RoundingMode } from './types'

/** PS1 EXE divide-by-100: mult 0x51EB851F, mfhi, arithmetic >> 5 (±1 vs trunc/100). */
const PS1_DIV100_MAGIC = 0x51eb851f

export function trunc(value: number): number {
  return Math.trunc(value)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function sumIncrements(increments: number[], stage: number): number {
  const capped = clamp(Math.floor(stage), 0, increments.length)
  let total = 0
  for (let i = 0; i < capped; i += 1) total += increments[i]
  return total
}

export function div100Ps1(value: number): number {
  const x = Math.trunc(value) | 0
  const product = BigInt.asIntN(32, BigInt(x)) * BigInt(PS1_DIV100_MAGIC)
  let hi = Number(product >> 32n)
  if (hi > 0x7fffffff) hi -= 0x100000000
  return hi >> 5
}

/** ROM 0x8007d190: 100 + trunc_toward_zero((sync − 50) / 2); always an integer. */
export function syncFactorPs1(syncRate: number | null): number {
  if (syncRate == null) return 100
  return 100 + Math.trunc((syncRate - 50) / 2)
}

/** Apply integer EVA sync to an already 限界-capped hit/回避+运动性 term (÷100 with sync factor). */
export function applySyncToCappedStat(
  cappedStat: number,
  syncRate: number | null,
  mode: RoundingMode,
): number {
  if (syncRate == null) return Math.trunc(cappedStat)
  if (mode !== 'ps1_spec') {
    return Math.trunc((cappedStat / 100) * syncFactorPs1(syncRate))
  }
  return mulPercent(cappedStat, syncFactorPs1(syncRate), mode)
}

export function percentFactor(value: number): number {
  return Math.round(value * 100)
}

function div100Plain(value: number): number {
  return trunc(value / 100)
}

export function divideBy100(value: number, mode: RoundingMode): number {
  return mode === 'ps1_spec' ? div100Ps1(value) : div100Plain(value)
}

/** Multiply by percent/100 using the PS1 reciprocal when mode is ps1_spec. */
export function mulPercent(value: number, percent: number, mode: RoundingMode): number {
  const product = Math.trunc(value) * Math.trunc(percent)
  return divideBy100(product, mode)
}

/**
 * SLPS-019.24 0x8007CD70: weapon ATK (incl. upgrades) → sync → weapon terrain % → pilot ATK → morale → terrain adapt %.
 * Each multiply followed by ÷100 (fixed-point in ps1_spec).
 */
export function computeAttackPower(
  weapon: number,
  weaponAdaptPct: number,
  pilotAttack: number,
  syncFactor: number,
  morale: number,
  terrainPct: number,
  mode: RoundingMode,
): number {
  if (mode === 'floor_each_step') {
    let value = weapon
    value = trunc(value * (syncFactor / 100))
    value = trunc(value * (weaponAdaptPct / 100))
    value = trunc(value * pilotAttack)
    value = trunc(value * (morale / 100))
    value = trunc(value * (terrainPct / 100))
    return value
  }
  let value = divideBy100(weapon * syncFactor, mode)
  value = divideBy100(value * weaponAdaptPct, mode)
  value = divideBy100(value * pilotAttack, mode)
  value = divideBy100(value * morale, mode)
  value = divideBy100(value * terrainPct, mode)
  return Math.trunc(value)
}

export function computeDefensePower(
  armor: number,
  morale: number,
  terrainPct: number,
  mode: RoundingMode,
): number {
  if (mode === 'floor_each_step') {
    return trunc(trunc(trunc(armor) * (morale / 100)) * (terrainPct / 100))
  }
  let value = divideBy100(armor * morale, mode)
  return Math.trunc(divideBy100(value * terrainPct, mode))
}

export function applyMultiplier(value: number, multiplier: number, mode: RoundingMode): number {
  const next = value * multiplier
  if (multiplier === 0.5 && mode === 'ps1_spec') {
    return halveDamagePs1(value)
  }
  if (multiplier === 1.5 && mode === 'ps1_spec') {
    return mulPercent(value, 150, mode)
  }
  if (mode === 'ps1_spec' || mode === 'floor_each_step') return trunc(next)
  return trunc(next)
}

/** 防御 / シールド halving: arithmetic shift right by 1 (odd positive damage floors). */
export function halveDamagePs1(value: number): number {
  const x = Math.trunc(value)
  return x >> 1
}

/** PS1-style combined product: keep fractional intermediates, truncate the stored power. */
export function finishPower(raw: number, mode: RoundingMode, parts: number[]): number {
  if (mode === 'floor_each_step') {
    let value = parts[0] ?? 0
    for (let i = 1; i < parts.length; i += 1) {
      value = trunc(value * parts[i])
    }
    return value
  }
  return trunc(raw)
}