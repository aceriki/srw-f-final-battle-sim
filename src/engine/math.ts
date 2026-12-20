import type { RoundingMode } from './types'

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

export function applyMultiplier(value: number, multiplier: number, mode: RoundingMode): number {
  const next = value * multiplier
  if (mode === 'ps1_spec' || mode === 'floor_each_step') return trunc(next)
  return trunc(next)
}
