import unitsJson from '../data/units.json'
import weaponsJson from '../data/weapons.json'
import pilotsJson from '../data/pilots.json'
import systemsJson from '../data/systems.json'
import type {
  AdaptGrade,
  PilotRecord,
  TerrainKey,
  TerrainTile,
  UnitRecord,
  WeaponRecord,
} from './types'

export const units = unitsJson as UnitRecord[]
export const weapons = weaponsJson as WeaponRecord[]
export const pilots = pilotsJson as PilotRecord[]
export const systems = systemsJson as SystemsData

export interface SystemsData {
  meta: Record<string, string>
  terrainAdaptation: {
    individual: Record<string, number>
    combinedBySum: Record<string, { grade: AdaptGrade; multiplier: number }>
    zeroForcesE: boolean
    weapon: Record<string, number>
    weaponDashFixedDamage: number
    terrainReferenceRule: Record<string, 'attacker' | 'defender'>
  }
  terrainEffects: Array<{
    name: string
    damageReduction: number
    hitReduction: number
    hpRecovery: number
    enRecovery: number
  }>
  sizeModifiers: Record<string, number>
  morale: {
    base: number
    min: number
    max: number
    onKill: number
    onAllyKillOther: number
    onHit: number
    onDodge: number
    onResupply: number
    onAllyKilledByPersonality: Record<string, number>
  }
  unitUpgrades: {
    maxStage: number
    hpCap: number
    stages: Record<
      keyof {
        hp: number
        en: number
        mobility: number
        armor: number
        limit: number
      },
      { increments: number[]; total: number }
    >
    fullUpgradeBonuses: Array<{
      id: string
      label: string
      move?: number
      hp?: number
      en?: number
      mobility?: number
      armor?: number
    }>
  }
  weaponUpgrades: {
    maxStage: number
    grades: Record<
      string,
      { increments: number[]; costs: number[]; totalGain: number; totalCost: number }
    >
  }
  spirits: Array<Record<string, unknown> & { id: string; name: string }>
  parts: Array<Record<string, unknown> & { id: string; name: string }>
  skills: Record<string, unknown>
  barriers: {
    priorityOrder: string[]
    items: Record<
      string,
      {
        name: string
        type: string
        reduction: number
        threshold: number | null
        enCost: number
        beamOnly: boolean
        neutralizedBySameAbilityInMelee?: boolean
      }
    >
  }
  trustBonusLevels: Record<string, { range: number; pct: number }>
  verificationCases: VerificationCase[]
}

export interface VerificationCase {
  id: string
  source: string
  description: string
  attacker: {
    pilotName: string
    unitName: string
    weaponName: string
    weaponAttack: number
    weaponCategory: string
    weaponIsBeam: boolean
    weaponTerrainGrade: string
    pilotAttackStat: number
    syncRate?: number
    combinedTerrainGrade: string
    morale: number
  }
  defender: {
    unitName: string
    armor: number
    combinedTerrainGrade: string
    morale: number
    terrainDamageReduction: number
    abilities: string[]
  }
  expected: {
    attackPower: number
    defensePower: number
    damage: number
    barrierBlocked?: boolean
    syncAdjustedAttackStat?: number
    tolerance: number
    notes?: string
  }
}

const SEA_TILES = new Set(['池', '川', '湖', '海', '深海', 'ギアナ高地・川', '月の海'])
const AIR_TILES = new Set(['ギアナ高地・空中'])
const SPACE_TILES = new Set([
  '宇宙空間',
  '暗礁空域',
  '残がい',
  'コロニー',
  '地球',
  'ルナツー',
  '月面都市',
  '月面',
  '月の残がい',
  '月',
  'クレーター',
  'クレパス',
  'コロニーレーザー',
  'コロニーミラー',
  'ラビアンローズ',
  'ア・バオア・クー',
  'アクシズ',
  'ソロモン',
  '土星',
  '火星',
  '火星基地',
  '火星・岩1',
  '火星・岩2',
  '火星・ガケ1',
  '火星・ガケ2',
  '火星の荒地',
  '火星のクレパス',
])

function classifyTile(name: string): TerrainKey {
  if (SPACE_TILES.has(name)) return 'space'
  if (SEA_TILES.has(name)) return 'sea'
  if (AIR_TILES.has(name)) return 'air'
  return 'land'
}

export const terrainTiles: TerrainTile[] = systems.terrainEffects.map((tile, index) => ({
  id: `t_${String(index).padStart(2, '0')}`,
  name: tile.name,
  damageReduction: tile.damageReduction,
  hitReduction: tile.hitReduction,
  hpRecovery: tile.hpRecovery,
  enRecovery: tile.enRecovery,
  adaptKey: classifyTile(tile.name),
}))

export const unitsById = new Map(units.map((unit) => [unit.id, unit]))
export const weaponsById = new Map(weapons.map((weapon) => [weapon.id, weapon]))
export const pilotsById = new Map(pilots.map((pilot) => [pilot.id, pilot]))
export const tilesById = new Map(terrainTiles.map((tile) => [tile.id, tile]))

export const seriesList = [...new Set(units.map((unit) => unit.series))].sort((a, b) =>
  a.localeCompare(b, 'ja'),
)

export function getUnit(id: string): UnitRecord {
  const unit = unitsById.get(id)
  if (!unit) throw new Error(`Unknown unit ${id}`)
  return unit
}

export function getWeapon(id: string): WeaponRecord {
  const weapon = weaponsById.get(id)
  if (!weapon) throw new Error(`Unknown weapon ${id}`)
  return weapon
}

export function getPilot(id: string): PilotRecord {
  const pilot = pilotsById.get(id)
  if (!pilot) throw new Error(`Unknown pilot ${id}`)
  return pilot
}

export function getTile(id: string): TerrainTile {
  const tile = tilesById.get(id)
  if (!tile) throw new Error(`Unknown terrain ${id}`)
  return tile
}

export function findUnitByName(name: string, faction?: UnitRecord['faction']): UnitRecord | undefined {
  return units.find((unit) => unit.name === name && (faction ? unit.faction === faction : true))
}

export function findPilotByName(name: string, faction?: PilotRecord['faction']): PilotRecord | undefined {
  return pilots.find((pilot) => pilot.name === name && (faction ? pilot.faction === faction : true))
}

export function findWeaponOnUnit(unit: UnitRecord, weaponName: string): WeaponRecord | undefined {
  return unit.weaponIds.map((id) => weaponsById.get(id)).find((weapon) => weapon?.name === weaponName)
}

export function fallbackPilot(unit: UnitRecord): PilotRecord {
  if (unit.defaultPilotId && pilotsById.has(unit.defaultPilotId)) {
    return pilotsById.get(unit.defaultPilotId)!
  }
  const sameSeries = pilots.find(
    (pilot) =>
      pilot.series === unit.series &&
      (unit.faction === 'both' || pilot.faction === unit.faction || unit.faction === pilot.faction),
  )
  if (sameSeries) return sameSeries
  const sameFaction = pilots.find((pilot) => unit.faction === 'both' || pilot.faction === unit.faction)
  return sameFaction ?? pilots[0]
}

export function tileLabel(tile: TerrainTile): string {
  const dup = terrainTiles.filter((item) => item.name === tile.name)
  if (dup.length < 2) return tile.name
  const index = dup.findIndex((item) => item.id === tile.id) + 1
  return `${tile.name} (${index})`
}

export const TERRAIN_LABELS: Record<TerrainKey, string> = {
  air: '空',
  land: '陆',
  sea: '海',
  space: '宇',
}

export const ADAPT_LABELS: Record<string, string> = {
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  E: 'E',
  '-': '－',
}
