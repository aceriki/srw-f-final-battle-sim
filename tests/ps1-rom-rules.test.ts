import { describe, expect, it } from 'vitest'
import { predictAttack } from '../src/engine/battle'
import { findUnitByName, weaponsById } from '../src/engine/data'
import {
  applySyncToCappedStat,
  computeAttackPower,
  div100Ps1,
  halveDamagePs1,
  mulPercent,
  syncFactorPs1,
} from '../src/engine/math'
import { createDefaultSide } from '../src/engine/snapshot'
import { DEFAULT_EDGE_CASES } from '../src/engine/types'

describe('PS1 ROM divide-by-100 (0x51EB851F)', () => {
  it('differs from trunc/100 by at most 1 on positive products', () => {
  const samples = [985_500, 553_840, 7_001, 49_999, 118_2600, 481_600]
    for (const n of samples) {
      const plain = Math.trunc(n / 100)
      const ps1 = div100Ps1(n)
      expect(Math.abs(ps1 - plain)).toBeLessThanOrEqual(1)
    }
  })

  it('matches verification presets (weapon → sync → terrain → pilot → morale → terrain)', () => {
    const romAttack = (weapon: number, sync: number, pilot: number, terrain: number) =>
      computeAttackPower(weapon, 100, pilot, sync, 100, terrain, 'ps1_spec')
    expect(romAttack(4500, 100, 219, 120)).toBe(11826)
    expect(romAttack(2800, syncFactorPs1(80), 172, 120)).toBe(6645)
  })

  it('uses integer trunc-toward-zero sync factor (odd sync values)', () => {
    expect(syncFactorPs1(77)).toBe(113)
    expect(syncFactorPs1(81)).toBe(115)
    expect(syncFactorPs1(42)).toBe(96)
    expect(100 + (77 - 50) / 2).not.toBe(syncFactorPs1(77))
  })

  it('differs from pilot-before-sync order when both sync and weapon terrain are non-100%', () => {
    const weapon = 3111
    const pilot = 185
    const sync = syncFactorPs1(77)
    const adapt = 80
    const morale = 110
    const terrain = 120
    const rom = computeAttackPower(weapon, adapt, pilot, sync, morale, terrain, 'ps1_spec')
    let wrong = div100Ps1(weapon * adapt)
    wrong = div100Ps1(wrong * pilot)
    wrong = div100Ps1(wrong * sync)
    wrong = div100Ps1(wrong * morale)
    wrong = div100Ps1(wrong * terrain)
    expect(rom).toBe(6866)
    expect(wrong).toBe(6864)
    expect(rom).not.toBe(wrong)
  })
})

describe('防御 command halving (sra 1)', () => {
  it('floors odd positive damage', () => {
    expect(halveDamagePs1(7)).toBe(3)
    expect(halveDamagePs1(11)).toBe(5)
    expect(halveDamagePs1(10)).toBe(5)
  })
})

describe('minimum damage 10 after 防御', () => {
  it('applies floor of 10 only after halving', () => {
    const nu = findUnitByName('νガンダム', 'ally')!
    const target = findUnitByName('ザクIII', 'enemy')!
    const rifle = nu.weaponIds.map((id) => weaponsById.get(id)!).find((w) => w.name === 'ビームライフル')!
    const attacker = createDefaultSide(nu.id, {
      weaponId: rifle.id,
      weaponAttackOverride: 2100,
      pilotAttackOverride: 1,
      morale: 50,
      combinedTerrainOverride: 'E',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(target.id, {
      action: 'defend',
      armorOverride: 2000,
      morale: 50,
      combinedTerrainOverride: 'E',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
      en: 0,
    })
    const result = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    expect(result.prediction.damageOnHit).toBe(10)
  })
})

describe('hit rate (X−Y) through multipliers', () => {
  it('allows negative delta until terrain/size, then clamps before 集中', () => {
    const nu = findUnitByName('νガンダム', 'ally')!
    const target = findUnitByName('ザクIII', 'enemy')!
    const built = createDefaultSide(nu.id, {
      customStats: { hit: 50, reaction: 0 },
      level: 1,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const def = createDefaultSide(target.id, {
      customStats: { evade: 400, reaction: 0 },
      level: 60,
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const miss = predictAttack(built, def, DEFAULT_EDGE_CASES)
    expect(miss.prediction.hitRate).toBe(0)
    const preClamp = miss.prediction.steps.find((s) => s.key === 'hit-pre-clamp')
    expect(preClamp).toBeDefined()
    expect(Number(preClamp!.value)).toBeLessThan(0)
  })
})

describe('ROM hit/evade sync after 限界', () => {
  it('applies integer sync only to the capped 命中+运动性 term', () => {
    const capped = 120
    expect(applySyncToCappedStat(capped, 77, 'ps1_spec')).toBe(mulPercent(capped, 113, 'ps1_spec'))
    expect(applySyncToCappedStat(capped, 77, 'ps1_spec')).not.toBe(
      Math.trunc((capped / 100) * (100 + (77 - 50) / 2)),
    )
  })

  it('adds min(反応, 限界) as a separate hit-side term in predictAttack', () => {
    const eva = findUnitByName('エヴァ初号機', 'ally')!
    const target = findUnitByName('ザクIII', 'enemy')!
    const attacker = createDefaultSide(eva.id, {
      syncRate: 77,
      customStats: { hit: 100, reaction: 360 },
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(target.id, {
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const { attacker: atkSnap, prediction } = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    expect(prediction.steps.find((s) => s.key === 'reaction-hit')?.value).toBe(
      String(Math.min(360, atkSnap.limit)),
    )
  })
})

describe('集中 timing', () => {
  it('adds ±30 after percent multipliers, not as a multiplier', () => {
    const nu = findUnitByName('νガンダム', 'ally')!
    const target = findUnitByName('ザクIII', 'enemy')!
    const attacker = createDefaultSide(nu.id, {
      level: 5,
      customStats: { hit: 30, reaction: 0 },
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(target.id, {
      action: 'cannotCounter',
      level: 20,
      customStats: { evade: 80, reaction: 0 },
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const plain = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    const focused = predictAttack(
      { ...attacker, spirits: ['focus'] },
      defender,
      DEFAULT_EDGE_CASES,
    )
    const plainFocusStep = Number(plain.prediction.steps.find((s) => s.key === 'hit-pre-clamp')?.value ?? 0)
    const focusStep = focused.prediction.steps.find((s) => s.key === 'focus')
    expect(focusStep).toBeDefined()
    expect(Number(focusStep!.value)).toBe(plainFocusStep + 30)

    const terrainPct = 100
    const sizePct = 100
    const synth = mulPercent(mulPercent(-5, terrainPct, 'ps1_spec'), sizePct, 'ps1_spec')
    const afterFocus = Math.max(0, synth) + 30
    expect(afterFocus).toBe(30)
  })
})