import type { PilotRecord, PilotStats } from './types'
import { clamp } from './math'

const FALLBACK_GROWTH: PilotStats = {
  melee: 1,
  ranged: 1,
  hit: 2,
  evade: 2,
  skill: 1,
  reaction: 1,
  sp: 1,
}

export function statsAtLevel(pilot: PilotRecord, level: number): PilotStats {
  const lv = clamp(Math.floor(level), 1, 60)
  const keys = Object.keys(FALLBACK_GROWTH) as Array<keyof PilotStats>
  const stats = { ...pilot.baseStats }
  for (const key of keys) {
    const base = pilot.baseStats[key]
    const max = pilot.maxStats?.[key]
    if (typeof max === 'number') {
      stats[key] = Math.round(base + ((max - base) * (lv - 1)) / 59)
    } else {
      stats[key] = base + FALLBACK_GROWTH[key] * (lv - 1)
    }
  }
  return stats
}

export function skillLevelAt(pilot: PilotRecord, skillId: string, level: number): number {
  const skill = pilot.skills.find((item) => item.id === skillId)
  if (!skill) return 0
  let current = 0
  for (const entry of skill.levels) {
    if (entry.learnLevel <= level) current = Math.max(current, entry.level)
  }
  return current
}

export function learnedSkillLevels(pilot: PilotRecord, level: number): Record<string, number> {
  const result: Record<string, number> = {}
  for (const skill of pilot.skills) {
    const learned = skillLevelAt(pilot, skill.id, level)
    if (learned > 0) result[skill.id] = learned
  }
  return result
}
