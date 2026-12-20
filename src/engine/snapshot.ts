import {
  fallbackPilot,
  getPilot,
  getTile,
  getUnit,
  getWeapon,
  systems,
  weaponsById,
} from './data'
import { learnedSkillLevels, statsAtLevel } from './growth'
import { clamp, sumIncrements } from './math'
import type {
  AdaptGrade,
  CombatSnapshot,
  Faction,
  PilotStats,
  SideConfig,
  TerrainAdapt,
  TerrainKey,
  UnitUpgradeStages,
  WeaponRecord,
} from './types'
import { DEFAULT_UNIT_UPGRADES } from './types'

const NT_TABLE = (systems.skills.NT as { levels: Record<string, { hit: number; evade: number }> }).levels
const AURA_TABLE = (
  systems.skills.aura_battler as {
    levels: Record<string, { evade: number; hyperAuraSlashBonus: number }>
  }
).levels

export function createDefaultSide(unitId: string, overrides: Partial<SideConfig> = {}): SideConfig {
  const unit = getUnit(unitId)
  const pilot = unit.defaultPilotId ? getPilot(unit.defaultPilotId) : fallbackPilot(unit)
  const firstWeapon = unit.weaponIds[0]
  const ammo: Record<string, number> = {}
  for (const weaponId of unit.weaponIds) {
    const weapon = weaponsById.get(weaponId)
    if (weapon?.ammo != null) ammo[weaponId] = weapon.ammo
  }
  const tile = getTile(overrides.terrainTileId ?? 't_00')
  return {
    unitId,
    pilotId: pilot.id,
    level: 1,
    customStats: null,
    unitUpgrades: { ...DEFAULT_UNIT_UPGRADES },
    fullUpgradeBonus: null,
    fullUpgradeTerrain: null,
    parts: [],
    morale: 100,
    hp: unit.hp,
    en: unit.en,
    ammo,
    syncRate: 50,
    trustEnabled: false,
    trustLevel: 1,
    spirits: [],
    weaponId: firstWeapon,
    weaponUpgrade: 0,
    terrainTileId: tile.id,
    adaptTerrain: tile.adaptKey,
    airborne: false,
    action: 'counter',
    hyperModeLatched: false,
    weaponAttackOverride: null,
    armorOverride: null,
    pilotAttackOverride: null,
    combinedTerrainOverride: null,
    ...overrides,
  }
}

export function isFullyUpgraded(upgrades: UnitUpgradeStages): boolean {
  return (
    upgrades.hp >= 10 &&
    upgrades.en >= 10 &&
    upgrades.mobility >= 10 &&
    upgrades.armor >= 10 &&
    upgrades.limit >= 10
  )
}

function applyParts(
  unitHp: number,
  unitEn: number,
  mobility: number,
  armor: number,
  limit: number,
  move: number,
  adapt: TerrainAdapt,
  abilities: string[],
  parts: string[],
  slots: number,
): {
  hp: number
  en: number
  mobility: number
  armor: number
  limit: number
  move: number
  adapt: TerrainAdapt
  abilities: string[]
  rangeBonus: number
} {
  const equipped = parts.slice(0, Math.max(0, slots))
  let hp = unitHp
  let en = unitEn
  let mob = mobility
  let arm = armor
  let lim = limit
  let mv = move
  let rangeBonus = 0
  const nextAdapt = { ...adapt }
  const nextAbilities = [...abilities]

  for (const partId of equipped) {
    const part = systems.parts.find((item) => item.id === partId)
    if (!part) continue
    if (typeof part.hp === 'number') hp += part.hp
    if (typeof part.en === 'number') en += part.en
    if (typeof part.mobility === 'number') mob += part.mobility
    if (typeof part.armor === 'number') arm += part.armor
    if (typeof part.limit === 'number') lim += part.limit
    if (typeof part.move === 'number') mv += part.move
    if (typeof part.rangeBonus === 'number') rangeBonus += part.rangeBonus
    if (part.grantsAbility === 'beam_coat' && !nextAbilities.includes('beam_coat')) {
      nextAbilities.push('beam_coat')
    }
    if (part.grantsAirAdaptation === 'A') nextAdapt.air = 'A'
  }

  return {
    hp,
    en,
    mobility: mob,
    armor: arm,
    limit: lim,
    move: mv,
    adapt: nextAdapt,
    abilities: nextAbilities,
    rangeBonus,
  }
}

export function weaponUpgradeGain(weapon: WeaponRecord, stage: number): number {
  if (!weapon.upgradeGrade) return 0
  const table = systems.weaponUpgrades.grades[weapon.upgradeGrade]
  if (!table) return 0
  return sumIncrements(table.increments, stage)
}

export function buildSnapshot(side: SideConfig, factionOverride?: Faction): CombatSnapshot {
  const unit = getUnit(side.unitId)
  const pilot = getPilot(side.pilotId)
  const weapon = getWeapon(side.weaponId)
  const tile = getTile(side.terrainTileId)
  const level = clamp(side.level, 1, 99)
  const grown = statsAtLevel(pilot, level)
  const stats: PilotStats = { ...grown, ...(side.customStats ?? {}) }
  const skillLevels = learnedSkillLevels(pilot, level)

  const hpBonus = sumIncrements(systems.unitUpgrades.stages.hp.increments, side.unitUpgrades.hp)
  const enBonus = sumIncrements(systems.unitUpgrades.stages.en.increments, side.unitUpgrades.en)
  const mobBonus = sumIncrements(systems.unitUpgrades.stages.mobility.increments, side.unitUpgrades.mobility)
  const armorBonus = sumIncrements(systems.unitUpgrades.stages.armor.increments, side.unitUpgrades.armor)
  const limitBonus = sumIncrements(systems.unitUpgrades.stages.limit.increments, side.unitUpgrades.limit)

  let hpMax = Math.min(systems.unitUpgrades.hpCap, unit.hp + hpBonus)
  let enMax = unit.en + enBonus
  let mobility = unit.mobility + mobBonus
  let armor = unit.armor + armorBonus
  let limit = unit.limit + limitBonus
  let move = unit.move
  let adapt: TerrainAdapt = { ...unit.terrain }
  let abilities = [...unit.abilities]

  if (isFullyUpgraded(side.unitUpgrades) && side.fullUpgradeBonus) {
    const bonus = systems.unitUpgrades.fullUpgradeBonuses.find((item) => item.id === side.fullUpgradeBonus)
    if (bonus?.hp) hpMax = Math.min(systems.unitUpgrades.hpCap, hpMax + bonus.hp)
    if (bonus?.en) enMax += bonus.en
    if (bonus?.mobility) mobility += bonus.mobility
    if (bonus?.armor) armor += bonus.armor
    if (bonus?.move) move += bonus.move
    if (side.fullUpgradeBonus === 'terrain_a' && side.fullUpgradeTerrain) {
      adapt[side.fullUpgradeTerrain] = 'A'
    }
  }

  const partResult = applyParts(
    hpMax,
    enMax,
    mobility,
    armor,
    limit,
    move,
    adapt,
    abilities,
    side.parts,
    unit.partSlots,
  )
  hpMax = Math.min(systems.unitUpgrades.hpCap, partResult.hp)
  enMax = partResult.en
  mobility = partResult.mobility
  armor = partResult.armor
  limit = partResult.limit
  move = partResult.move
  adapt = partResult.adapt
  abilities = partResult.abilities

  const spirits = expandSpirits(side.spirits)
  const hasMeikyo = (skillLevels.meikyo_shisui ?? 0) > 0
  const hyperMode =
    hasMeikyo && (side.hyperModeLatched || side.morale >= 130 || abilities.includes('hyper_mode'))

  if (hyperMode) {
    stats.melee += 10
    stats.ranged += 10
    stats.hit += 10
    stats.evade += 10
    stats.reaction += 10
    stats.skill += 10
    mobility += 10
    limit += 10
  }

  if (side.pilotAttackOverride != null) {
    if (weapon.category === 'ranged') stats.ranged = side.pilotAttackOverride
    else stats.melee = side.pilotAttackOverride
  }

  const potentialActive =
    (skillLevels.potential ?? 0) > 0 && side.hp <= Math.floor(hpMax / 8)

  const trustPct =
    side.trustEnabled && side.trustLevel > 0
      ? (systems.trustBonusLevels[String(clamp(side.trustLevel, 1, 9))]?.pct ?? 0)
      : 0

  const weaponAttack =
    side.weaponAttackOverride ?? weapon.attack + weaponUpgradeGain(weapon, side.weaponUpgrade)

  if (side.armorOverride != null) armor = side.armorOverride

  const airborne = side.airborne && unit.moveType.includes('空')
  const adaptKey: TerrainKey = airborne ? 'air' : side.adaptTerrain

  return {
    unit,
    pilot,
    weapon,
    stats,
    skillLevels,
    hpMax,
    enMax,
    hp: clamp(side.hp, 0, hpMax),
    en: clamp(side.en, 0, enMax),
    mobility,
    armor,
    limit,
    move,
    size: unit.size,
    abilities,
    terrainAdapt: adapt,
    morale: clamp(side.morale, systems.morale.min, systems.morale.max),
    spirits,
    syncRate: (skillLevels.sync_rate ?? 0) > 0 ? side.syncRate : null,
    trustPct,
    tile,
    adaptKey,
    airborne,
    action: side.action,
    faction: factionOverride ?? unit.faction,
    weaponAttack,
    weaponUpgrade: side.weaponUpgrade,
    hyperMode,
    potentialActive,
  }
}

export function expandSpirits(ids: string[]): Set<string> {
  const set = new Set(ids)
  if (set.has('miracle')) {
    set.add('strike')
    set.add('flash')
    set.add('soul')
    set.add('accel')
    set.add('luck')
    set.add('super_guts')
  }
  if (set.has('soul')) set.delete('valor')
  return set
}

export function combinedAdaptation(
  pilotGrade: AdaptGrade,
  unitGrade: AdaptGrade,
): { grade: AdaptGrade; multiplier: number; sum: number } {
  const individual = systems.terrainAdaptation.individual
  const pilotValue = individual[pilotGrade] ?? 0
  const unitValue = individual[unitGrade] ?? 0
  if (systems.terrainAdaptation.zeroForcesE && (pilotValue === 0 || unitValue === 0)) {
    return { grade: 'E', multiplier: 0, sum: pilotValue + unitValue }
  }
  const sum = pilotValue + unitValue
  const combined = systems.terrainAdaptation.combinedBySum[String(sum)]
  return {
    grade: combined?.grade ?? 'E',
    multiplier: combined?.multiplier ?? 0,
    sum,
  }
}

export function weaponAdaptation(grade: AdaptGrade): number {
  return systems.terrainAdaptation.weapon[grade] ?? 0
}

export function ntBonus(level: number): { hit: number; evade: number } {
  if (level <= 0) return { hit: 0, evade: 0 }
  const row = NT_TABLE[String(clamp(level, 1, 9))]
  return { hit: row?.hit ?? 0, evade: row?.evade ?? 0 }
}

export function auraBonus(level: number): { evade: number; slash: number } {
  if (level <= 0) return { evade: 0, slash: 0 }
  const row = AURA_TABLE[String(clamp(level, 1, 9))]
  return { evade: row?.evade ?? 0, slash: row?.hyperAuraSlashBonus ?? 0 }
}

export function applySync(stat: number, syncRate: number | null): number {
  if (syncRate == null) return stat
  return (stat / 100) * (100 + (syncRate - 50) / 2)
}

export function attackStatForWeapon(snapshot: CombatSnapshot): number {
  return snapshot.weapon.category === 'ranged' ? snapshot.stats.ranged : snapshot.stats.melee
}

export function skillRequirementMet(snapshot: CombatSnapshot): boolean {
  const req = snapshot.weapon.reqSkill
  if (!req) return true
  if (req === 'NT_LV1') return (snapshot.skillLevels.NT ?? 0) >= 1 || (snapshot.skillLevels.enhanced_human ?? 0) >= 1
  if (req === 'NT_LV4') return (snapshot.skillLevels.NT ?? 0) >= 4 || (snapshot.skillLevels.enhanced_human ?? 0) >= 4
  if (req === 'aura_battler') return (snapshot.skillLevels.aura_battler ?? 0) >= 1
  if (req === '明鏡止水') return (snapshot.skillLevels.meikyo_shisui ?? 0) >= 1 || snapshot.hyperMode
  return true
}

export function weaponWarnings(snapshot: CombatSnapshot, ammoLeft: number | null): string[] {
  const warnings: string[] = []
  if (snapshot.weapon.category === 'support') warnings.push('支援武装无法造成战斗伤害')
  if (snapshot.weapon.reqMorale != null && snapshot.morale < snapshot.weapon.reqMorale) {
    warnings.push(`气力不足：需要 ${snapshot.weapon.reqMorale}，当前 ${snapshot.morale}`)
  }
  if (!skillRequirementMet(snapshot)) {
    warnings.push(`技能条件未满足：${snapshot.weapon.reqSkill}`)
  }
  if (snapshot.weapon.enCost > snapshot.en) {
    warnings.push(`EN 不足：需要 ${snapshot.weapon.enCost}，当前 ${snapshot.en}`)
  }
  if (snapshot.weapon.ammo != null && (ammoLeft ?? 0) <= 0) {
    warnings.push('弹药已耗尽')
  }
  if (snapshot.weapon.isAddedAt10Upgrade && snapshot.weaponUpgrade < 10) {
    warnings.push('该武装在武器 10 段改造后追加，当前改造段数不足')
  }
  return warnings
}

export function cutProbability(level: number): number {
  if (level <= 0) return 0
  if (level >= 9) return 1
  return level / 16
}

export function shieldProbability(level: number): number {
  if (level <= 0) return 0
  if (level >= 9) return 1 / 16
  return level / 16
}
