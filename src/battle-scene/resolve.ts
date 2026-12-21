import unitGraphicMapJson from './data/unit_graphic_map.json'
import timelineJson from './data/timeline.json'
import type { BattleCastMember, BattleTimeline, BattleTimelineStep, ResolvedBattleUnit } from './types'

const timeline = timelineJson as BattleTimeline

const castByRobotIndex = new Map<number, BattleCastMember>()
for (const member of timeline.cast) {
  castByRobotIndex.set(member.c_robot_idx, member)
}

const graphicByName = new Map<string, number>()
for (const row of unitGraphicMapJson.units as Array<{ rname: string; c_robot_idx: number; note?: string }>) {
  if (!graphicByName.has(row.rname)) {
    graphicByName.set(row.rname, row.c_robot_idx)
  }
}

export function resolveUnitGraphicIndex(unitName: string): number | null {
  return graphicByName.get(unitName) ?? null
}

export function resolveCastMember(graphicIndex: number | null): BattleCastMember | null {
  if (graphicIndex == null) return null
  return castByRobotIndex.get(graphicIndex) ?? null
}

export function resolveBattleUnit(unitName: string, pilotName: string): ResolvedBattleUnit {
  const graphicIndex = resolveUnitGraphicIndex(unitName)
  const cast = resolveCastMember(graphicIndex)
  return {
    unitName,
    pilotName,
    graphicIndex,
    cast,
    hasSprites: cast != null,
  }
}

/** Reconstructed attack choreography shared across prototype demos. */
export function defaultChoreographySteps(): BattleTimelineStep[] {
  const template =
    timeline.demos.find((demo) => demo.choreography === 'reconstructed') ?? timeline.demos[0]
  return template.steps
}

export const battleSceneBackground = 'bg_placeholder.png'