export interface BattleCastMember {
  id: string
  name: string
  db_num: number
  c_robot_idx: number
  graphic_field: number
  frames: string[]
  face: string
  mapping_note: string
}

export interface BattleTimelineStep {
  t: number
  attacker_frame: number
  defender_frame: number
  attacker_x: number
  defender_x: number
  fx: 'flash' | null
}

export interface BattleTimelineDemo {
  id: string
  title: string
  choreography: string
  choreography_note: string
  background: string
  attacker: string
  defender: string
  steps: BattleTimelineStep[]
}

export interface BattleTimeline {
  version: number
  mapping_rule: string
  cast: BattleCastMember[]
  demos: BattleTimelineDemo[]
}

export interface ResolvedBattleUnit {
  unitName: string
  pilotName: string
  graphicIndex: number | null
  cast: BattleCastMember | null
  hasSprites: boolean
}