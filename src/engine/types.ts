export type TerrainKey = 'air' | 'land' | 'sea' | 'space'
export type AdaptGrade = 'A' | 'B' | 'C' | 'D' | 'E' | '-'
export type SizeClass = 'S' | 'M' | 'L' | 'LL' | '??'
export type WeaponCategory = 'melee' | 'ranged' | 'melee_ranged' | 'support'
export type Faction = 'ally' | 'enemy' | 'both'
export type DefenderAction = 'counter' | 'defend' | 'evade' | 'cannotCounter'
export type RoundingMode = 'ps1_spec' | 'floor_each_step'
export type UpgradeGrade = 'A' | 'B' | 'C' | 'D'

export interface TerrainAdapt {
  air: AdaptGrade
  land: AdaptGrade
  sea: AdaptGrade
  space: AdaptGrade
}

export interface PilotStats {
  melee: number
  ranged: number
  hit: number
  evade: number
  skill: number
  reaction: number
  sp: number
}

export interface UnitRecord {
  id: string
  name: string
  series: string
  faction: Faction
  size: SizeClass
  moveType: string
  move: number
  hp: number
  en: number
  mobility: number
  armor: number
  limit: number
  partSlots: number
  terrain: TerrainAdapt
  abilities: string[]
  weaponIds: string[]
  defaultPilotId: string | null
  source: string
}

export interface WeaponRecord {
  id: string
  name: string
  attack: number
  rangeMin: number
  rangeMax: number
  hitMod: number
  critMod: number
  ammo: number | null
  enCost: number
  reqMorale: number | null
  reqSkill: string | null
  terrain: TerrainAdapt
  category: WeaponCategory
  isBeam: boolean
  isPostMove: boolean
  isMap: boolean
  isCuttable: boolean
  isAddedAt10Upgrade: boolean
  upgradeGrade: UpgradeGrade | null
  source: string
}

export interface SkillLevelEntry {
  level: number
  learnLevel: number
}

export interface PilotSkill {
  id: string
  name: string
  maxLevel: number
  levels: SkillLevelEntry[]
}

export interface PilotSpirit {
  id: string
  name: string
  learnLevel: number
  spCost: number
}

export interface TrustBonus {
  receiver: string
  giver: string
  levelThresholds: number[]
}

export interface PilotRecord {
  id: string
  name: string
  shortName: string
  series: string
  faction: 'ally' | 'enemy'
  personality: string
  baseLevel: number
  baseStats: PilotStats
  maxStats: PilotStats | null
  doubleActionLevel: number | null
  terrain: TerrainAdapt
  skills: PilotSkill[]
  spirits: PilotSpirit[]
  trustBonuses: TrustBonus[]
  source: string
}

export interface TerrainTile {
  id: string
  name: string
  damageReduction: number
  hitReduction: number
  hpRecovery: number
  enRecovery: number
  adaptKey: TerrainKey
}

export interface EdgeCaseConfig {
  evadeCommandBonus: number
  roundingMode: RoundingMode
  limitCapIncludesSkills: boolean
  bunshinWhenUnableToCounter: boolean
}

export interface UnitUpgradeStages {
  hp: number
  en: number
  mobility: number
  armor: number
  limit: number
}

export interface SideConfig {
  unitId: string
  pilotId: string
  level: number
  customStats: Partial<PilotStats> | null
  unitUpgrades: UnitUpgradeStages
  fullUpgradeBonus: string | null
  fullUpgradeTerrain: TerrainKey | null
  parts: string[]
  morale: number
  hp: number
  en: number
  ammo: Record<string, number>
  syncRate: number
  trustEnabled: boolean
  trustLevel: number
  spirits: string[]
  weaponId: string
  weaponUpgrade: number
  terrainTileId: string
  adaptTerrain: TerrainKey
  airborne: boolean
  action: DefenderAction
  hyperModeLatched: boolean
  weaponAttackOverride: number | null
  armorOverride: number | null
  pilotAttackOverride: number | null
  combinedTerrainOverride: AdaptGrade | null
}

export interface FormulaStep {
  key: string
  label: string
  value: string
  detail?: string
}

export interface CombatSnapshot {
  unit: UnitRecord
  pilot: PilotRecord
  weapon: WeaponRecord
  stats: PilotStats
  skillLevels: Record<string, number>
  hpMax: number
  enMax: number
  hp: number
  en: number
  mobility: number
  armor: number
  limit: number
  move: number
  size: SizeClass
  abilities: string[]
  terrainAdapt: TerrainAdapt
  morale: number
  spirits: Set<string>
  syncRate: number | null
  trustPct: number
  tile: TerrainTile
  adaptKey: TerrainKey
  airborne: boolean
  action: DefenderAction
  faction: Faction
  weaponAttack: number
  weaponUpgrade: number
  hyperMode: boolean
  potentialActive: boolean
}

export interface BarrierResult {
  id: string | null
  name: string | null
  activated: boolean
  nullified: boolean
  reducedBy: number
  enCost: number
  suppressedShield: boolean
  reason: string
}

export interface AttackPrediction {
  hitRate: number
  critRate: number
  cutRate: number
  shieldRate: number
  bunshinRate: number
  expectedDamage: number
  damageOnHit: number
  damageOnCrit: number
  damageOnHitShield: number
  damageOnCritShield: number
  barrier: BarrierResult
  nullified: boolean
  warnings: string[]
  steps: FormulaStep[]
  canAttack: boolean
}

export interface BattlePrediction {
  attack: AttackPrediction
  counter: AttackPrediction | null
  attacker: CombatSnapshot
  defender: CombatSnapshot
}

export interface SimEvent {
  text: string
}

export interface SingleSimResult {
  log: SimEvent[]
  attackerHp: number
  defenderHp: number
  attackerEn: number
  defenderEn: number
  attackerMorale: number
  defenderMorale: number
  attackerAmmo: Record<string, number>
  defenderAmmo: Record<string, number>
  attackHit: boolean
  attackDamage: number
  counterHit: boolean
  counterDamage: number
  defenderDestroyed: boolean
  attackerDestroyed: boolean
}

export interface MonteCarloResult {
  trials: number
  hitRate: number
  killRate: number
  averageDamage: number
  averageDamageOnHit: number
  critRate: number
  cutRate: number
  shieldRate: number
  bunshinRate: number
  damageHistogram: { damage: number; count: number }[]
}

export const DEFAULT_EDGE_CASES: EdgeCaseConfig = {
  evadeCommandBonus: 0,
  roundingMode: 'ps1_spec',
  limitCapIncludesSkills: true,
  bunshinWhenUnableToCounter: true,
}

export const DEFAULT_UNIT_UPGRADES: UnitUpgradeStages = {
  hp: 0,
  en: 0,
  mobility: 0,
  armor: 0,
  limit: 0,
}
