import {
  fallbackPilot,
  findPilotByName,
  findUnitByName,
  findWeaponOnUnit,
  getUnit,
  pilots,
  systems,
  terrainTiles,
} from './data'
import { createDefaultSide } from './snapshot'
import type { SideConfig } from './types'

export interface BattlePreset {
  id: string
  label: string
  attacker: SideConfig
  defender: SideConfig
}

function plainsId(): string {
  return terrainTiles.find((tile) => tile.name === '平原')?.id ?? terrainTiles[0].id
}

function spaceId(): string {
  return terrainTiles.find((tile) => tile.name === '宇宙空間')?.id ?? terrainTiles[0].id
}

function withPilot(unitId: string, pilotName: string, faction?: 'ally' | 'enemy'): string {
  const named = findPilotByName(pilotName, faction)
  if (named) return named.id
  return fallbackPilot(getUnit(unitId)).id
}

function strongestWeapon(unitId: string): string {
  const unit = getUnit(unitId)
  return unit.weaponIds[unit.weaponIds.length - 1] ?? unit.weaponIds[0]
}

function sideFor(
  unitName: string,
  faction: 'ally' | 'enemy' | 'both',
  pilotName: string | null,
  extras: Partial<SideConfig> = {},
): SideConfig {
  const unit = findUnitByName(unitName, faction) ?? findUnitByName(unitName)
  if (!unit) throw new Error(`Preset unit missing: ${unitName}`)
  const pilotId = pilotName ? withPilot(unit.id, pilotName, faction === 'both' ? undefined : faction) : fallbackPilot(unit).id
  const weapon = extras.weaponId ?? strongestWeapon(unit.id)
  return createDefaultSide(unit.id, {
    pilotId,
    weaponId: weapon,
    terrainTileId: extras.terrainTileId ?? plainsId(),
    adaptTerrain: extras.adaptTerrain ?? 'land',
    hp: unit.hp,
    en: unit.en,
    ...extras,
  })
}

function gradeMultiplier(grade: string): number {
  if (grade === 'A') return 1.2
  if (grade === 'B') return 1
  if (grade === 'C') return 0.8
  if (grade === 'D') return 0.6
  return 0
}

export function verificationPreset(caseId: string): BattlePreset {
  const verification = systems.verificationCases.find((item) => item.id === caseId)
  if (!verification) throw new Error(`Unknown verification case ${caseId}`)

  const attackerUnit =
    findUnitByName(verification.attacker.unitName, 'ally') ?? findUnitByName(verification.attacker.unitName)
  const defenderUnit =
    findUnitByName(verification.defender.unitName === 'クィン・マンサ' ? 'クイン・マンサ' : verification.defender.unitName, 'enemy') ??
    findUnitByName(verification.defender.unitName) ??
    findUnitByName('クイン・マンサ')
  if (!attackerUnit || !defenderUnit) throw new Error(`Verification units missing for ${caseId}`)

  const attackerPilot =
    findPilotByName(verification.attacker.pilotName, 'ally') ??
    findPilotByName(verification.attacker.pilotName, 'enemy') ??
    fallbackPilot(attackerUnit)
  const defenderPilot = fallbackPilot(defenderUnit)
  const weapon =
    findWeaponOnUnit(attackerUnit, verification.attacker.weaponName) ??
    attackerUnit.weaponIds.map((id) => id).map((id) => ({ id })).find(Boolean)

  const tileId = verification.attacker.weaponCategory === 'melee' ? plainsId() : spaceId()
  const adapt = verification.attacker.weaponCategory === 'melee' ? 'land' : 'space'

  const attacker = createDefaultSide(attackerUnit.id, {
    pilotId: attackerPilot.id,
    weaponId: typeof weapon === 'string' ? weapon : weapon?.id ?? attackerUnit.weaponIds[0],
    level: 55,
    morale: verification.attacker.morale,
    syncRate: verification.attacker.syncRate ?? 50,
    terrainTileId: tileId,
    adaptTerrain: adapt,
    weaponAttackOverride: verification.attacker.weaponAttack,
    pilotAttackOverride: verification.attacker.pilotAttackStat,
    combinedTerrainOverride: verification.attacker.combinedTerrainGrade as SideConfig['combinedTerrainOverride'],
    hp: attackerUnit.hp,
    en: attackerUnit.en,
  })

  const defender = createDefaultSide(defenderUnit.id, {
    pilotId: defenderPilot.id,
    morale: verification.defender.morale,
    terrainTileId: tileId,
    adaptTerrain: adapt,
    armorOverride: verification.defender.armor,
    combinedTerrainOverride: verification.defender.combinedTerrainGrade as SideConfig['combinedTerrainOverride'],
    action: 'cannotCounter',
    hp: defenderUnit.hp,
    en: Math.max(defenderUnit.en, 10),
  })

  return {
    id: verification.id,
    label: verification.id,
    attacker,
    defender,
  }
}

export const CLASSIC_PRESETS: BattlePreset[] = [
  verificationPreset('amuro_f91_vs_quin_mantha'),
  verificationPreset('dc_zaku3_vs_nu_gundam'),
  verificationPreset('shinji_eva01_vs_asshimar'),
  {
    id: 'nu_vs_sazabi',
    label: 'νガンダム vs サザビー',
    attacker: sideFor('νガンダム', 'ally', 'アムロ＝レイ', {
      level: 40,
      morale: 130,
      terrainTileId: spaceId(),
      adaptTerrain: 'space',
      spirits: ['valor'],
    }),
    defender: sideFor('サザビー', 'enemy', 'シャア＝アズナブル', {
      level: 42,
      morale: 130,
      terrainTileId: spaceId(),
      adaptTerrain: 'space',
      action: 'counter',
    }),
  },
  {
    id: 'god_vs_master',
    label: 'ゴッドガンダム vs 東方不敗',
    attacker: sideFor('ゴッドガンダム', 'ally', 'ドモン＝カッシュ', {
      level: 45,
      morale: 140,
      spirits: ['soul'],
    }),
    defender: sideFor('マスターガンダム', 'enemy', 'マスターアジア', {
      level: 48,
      morale: 140,
      action: 'counter',
    }),
  },
  {
    id: 'eva_vs_zeruel',
    label: 'エヴァ初号機 vs 第14使徒',
    attacker: sideFor('エヴァ初号機', 'ally', '碇シンジ', {
      level: 35,
      morale: 130,
      syncRate: 80,
    }),
    defender: sideFor('第14使徒ゼルエル', 'enemy', null, {
      level: 40,
      morale: 120,
      action: 'counter',
    }),
  },
  {
    id: 'billbine_vs_zwauth',
    label: 'ビルバイン vs ズワァース',
    attacker: sideFor('ビルバイン', 'ally', 'ショウ＝ザマ', {
      level: 38,
      morale: 130,
      spirits: ['focus'],
    }),
    defender: sideFor('ズワァース', 'enemy', null, {
      level: 36,
      morale: 130,
      action: 'counter',
    }),
  },
  {
    id: 'gunbuster_vs_monster',
    label: 'ガンバスター vs 宇宙怪獣',
    attacker: sideFor('ガンバスター', 'ally', 'タカヤノリコ', {
      level: 40,
      morale: 140,
      spirits: ['valor'],
    }),
    defender: sideFor('ビュードリファー', 'enemy', null, {
      level: 40,
      morale: 120,
      action: 'counter',
    }),
  },
]

export function gradeToMultiplier(grade: string): number {
  return gradeMultiplier(grade)
}

export function listPresetPilots(): typeof pilots {
  return pilots
}
