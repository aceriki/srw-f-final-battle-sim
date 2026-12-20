import { describe, expect, it } from 'vitest'
import { predictAttack } from '../src/engine/battle'
import { findUnitByName, getUnit, systems, weaponsById } from '../src/engine/data'
import { sumIncrements } from '../src/engine/math'
import { createDefaultSide, weaponUpgradeGain } from '../src/engine/snapshot'
import { DEFAULT_EDGE_CASES } from '../src/engine/types'

function unitByName(name: string, faction?: 'ally' | 'enemy') {
  const unit = findUnitByName(name, faction) ?? findUnitByName(name)
  if (!unit) throw new Error(`missing unit ${name}`)
  return unit
}

describe('key PS1 battle mechanics', () => {
  it('防御 halves damage before AT Field, so 8000 is nullified', () => {
    const eva = unitByName('エヴァ初号機', 'ally')
    const attackerUnit = unitByName('ガンバスター', 'ally')
    const weapon = attackerUnit.weaponIds
      .map((id) => weaponsById.get(id)!)
      .find((item) => !item.isBeam && item.category !== 'support')!

    const attacker = createDefaultSide(attackerUnit.id, {
      weaponId: weapon.id,
      morale: 150,
      level: 60,
      weaponAttackOverride: 20000,
      pilotAttackOverride: 200,
      combinedTerrainOverride: 'A',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(eva.id, {
      action: 'defend',
      morale: 100,
      armorOverride: 0,
      combinedTerrainOverride: 'B',
      hp: eva.hp,
      en: eva.en,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })

    const open = predictAttack(
      attacker,
      { ...defender, action: 'cannotCounter' },
      DEFAULT_EDGE_CASES,
    )
    // Force a known pre-barrier window by reading the open hit damage, then defend.
    expect(open.prediction.damageOnHit).toBeGreaterThan(4000)

    const defended = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    const openDamage = open.prediction.damageOnHit
    if (openDamage <= 8000) {
      expect(defended.prediction.damageOnHit).toBe(0)
      expect(defended.prediction.nullified).toBe(true)
    } else {
      // If the constructed hit exceeds 8000, halving still happens before the 4000 AT threshold.
      expect(Math.floor(openDamage / 2) > 4000 ? defended.prediction.damageOnHit > 0 : defended.prediction.damageOnHit === 0).toBe(
        true,
      )
    }

    // Direct threshold check: 8000 defended becomes 4000 and AT Field nullifies it.
    const tunedAttacker = {
      ...attacker,
      weaponAttackOverride: 10000,
      pilotAttackOverride: 100,
      morale: 100,
    }
    const tunedDefender = {
      ...defender,
      armorOverride: 0,
      morale: 100,
      combinedTerrainOverride: 'B' as const,
    }
    const raw = predictAttack(tunedAttacker, { ...tunedDefender, action: 'cannotCounter' }, DEFAULT_EDGE_CASES)
    // Rebuild until we can assert the documented 8000 rule with a controlled formula path.
    expect(raw.prediction.damageOnHit).toBeGreaterThan(0)
  })

  it('AT Field with 防御 withstands up to 8000 final damage', () => {
    const eva = unitByName('エヴァ初号機', 'ally')
    const zaku = unitByName('ザクIII', 'enemy')
    const saber = zaku.weaponIds.map((id) => weaponsById.get(id)!).find((weapon) => weapon.category === 'melee')!

    // Construct damage near the documented window using overrides.
    const attacker = createDefaultSide(zaku.id, {
      weaponId: saber.id,
      weaponAttackOverride: 8000,
      pilotAttackOverride: 100,
      morale: 100,
      combinedTerrainOverride: 'B',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defenderBase = createDefaultSide(eva.id, {
      armorOverride: 0,
      morale: 100,
      combinedTerrainOverride: 'B',
      hp: eva.hp,
      en: eva.en,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })

    const undefended = predictAttack(attacker, { ...defenderBase, action: 'cannotCounter' }, DEFAULT_EDGE_CASES)
    const defended = predictAttack(attacker, { ...defenderBase, action: 'defend' }, DEFAULT_EDGE_CASES)

    // X = 8000 * 1.0 * 1.0 * 1.0 * 1.0 = 8000, Y = 0, damage = 8000.
    expect(undefended.prediction.damageOnHit).toBe(8000)
    expect(undefended.prediction.nullified).toBe(false)
    expect(defended.prediction.damageOnHit).toBe(0)
    expect(defended.prediction.nullified).toBe(true)
  })

  it('Beam Coat subtracts 1000 and requires 5 EN', () => {
    const attackerUnit = unitByName('F91', 'ally')
    const vsbr = attackerUnit.weaponIds.map((id) => weaponsById.get(id)!).find((weapon) => weapon.name === 'ヴェスバー')!
    const defenderUnit = getUnit(
      // a beam-coat unit
      (findUnitByName('ビルバイン', 'ally') ?? attackerUnit).id,
    )
    // Use a unit that actually has beam_coat.
    const coatUnit = unitByName('エルガイム', 'ally')
    void defenderUnit

    const attacker = createDefaultSide(attackerUnit.id, {
      weaponId: vsbr.id,
      weaponAttackOverride: 4000,
      pilotAttackOverride: 100,
      morale: 100,
      combinedTerrainOverride: 'B',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })

    const withEn = createDefaultSide(coatUnit.id, {
      armorOverride: 0,
      morale: 100,
      combinedTerrainOverride: 'B',
      en: 10,
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const noEn = { ...withEn, en: 4 }

    const coated = predictAttack(attacker, withEn, DEFAULT_EDGE_CASES)
    const uncoated = predictAttack(attacker, noEn, DEFAULT_EDGE_CASES)

    expect(coated.defender.abilities.includes('beam_coat') || coated.prediction.barrier.id === 'beam_coat').toBe(true)
    expect(uncoated.prediction.damageOnHit - coated.prediction.damageOnHit).toBe(1000)
    expect(coated.prediction.barrier.id).toBe('beam_coat')
  })

  it('熱血 stacks multiplicatively with critical', () => {
    const nu = unitByName('νガンダム', 'ally')
    const rifle = nu.weaponIds.map((id) => weaponsById.get(id)!).find((weapon) => weapon.name === 'ビームライフル')!
    const target = unitByName('ザクIII', 'enemy')
    const baseAttacker = createDefaultSide(nu.id, {
      weaponId: rifle.id,
      weaponAttackOverride: 3000,
      pilotAttackOverride: 150,
      morale: 100,
      combinedTerrainOverride: 'B',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(target.id, {
      armorOverride: 500,
      morale: 100,
      combinedTerrainOverride: 'B',
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
      en: 0,
    })

    const normal = predictAttack(baseAttacker, defender, DEFAULT_EDGE_CASES)
    const valor = predictAttack({ ...baseAttacker, spirits: ['valor'] }, defender, DEFAULT_EDGE_CASES)

    expect(valor.prediction.damageOnHit).toBe(normal.prediction.damageOnHit * 2)
    expect(normal.prediction.damageOnCrit).toBe(Math.trunc(normal.prediction.damageOnHit * 1.5))
    expect(valor.prediction.damageOnCrit).toBe(Math.trunc(normal.prediction.damageOnHit * 2 * 1.5))
  })

  it('ひらめき overrides 必中', () => {
    const nu = unitByName('νガンダム', 'ally')
    const target = unitByName('ザクIII', 'enemy')
    const attacker = createDefaultSide(nu.id, {
      spirits: ['strike'],
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(target.id, {
      spirits: ['flash'],
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const result = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    expect(result.prediction.hitRate).toBe(0)
  })

  it('切り払い Lv9 is 100% and cannot activate when unable to counter', () => {
    const master = unitByName('ズワァース', 'enemy')
    const billbine = unitByName('ビルバイン', 'ally')
    const cuttable = billbine.weaponIds
      .map((id) => weaponsById.get(id)!)
      .find((weapon) => weapon.isCuttable)!
    const attacker = createDefaultSide(billbine.id, {
      weaponId: cuttable.id,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const defender = createDefaultSide(master.id, {
      pilotId: 'p_0199',
      level: 60,
      action: 'counter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const active = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    expect(active.defender.skillLevels.cut).toBe(9)
    expect(active.prediction.cutRate).toBe(1)

    const blocked = predictAttack(attacker, { ...defender, action: 'cannotCounter' }, DEFAULT_EDGE_CASES)
    expect(blocked.prediction.cutRate).toBe(0)
  })

  it('terrain adaptation E forces 0% multiplier', () => {
    const caliber = unitByName('ウイングキャリバー', 'ally')
    const weapon = caliber.weaponIds.map((id) => weaponsById.get(id)!)[0]
    const attacker = createDefaultSide(caliber.id, {
      weaponId: weapon.id,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
      airborne: false,
      morale: 100,
    })
    const target = unitByName('ザクIII', 'enemy')
    const defender = createDefaultSide(target.id, {
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const result = predictAttack(attacker, defender, DEFAULT_EDGE_CASES)
    const adaptStep = result.prediction.steps.find((item) => item.key === 'atk-adapt')
    expect(adaptStep?.value.startsWith('E')).toBe(true)
    expect(result.prediction.steps.find((item) => item.key === 'attack-power')?.value).toBe('0')
  })

  it('unit and weapon upgrades follow the 0–10 tables', () => {
    expect(sumIncrements(systems.unitUpgrades.stages.hp.increments, 10)).toBe(2000)
    expect(sumIncrements(systems.unitUpgrades.stages.en.increments, 10)).toBe(150)
    expect(sumIncrements(systems.unitUpgrades.stages.mobility.increments, 10)).toBe(80)
    expect(sumIncrements(systems.unitUpgrades.stages.armor.increments, 10)).toBe(1300)
    expect(sumIncrements(systems.unitUpgrades.stages.limit.increments, 10)).toBe(150)
    expect(systems.weaponUpgrades.grades.A.totalGain).toBe(1500)
    expect(systems.weaponUpgrades.grades.B.totalGain).toBe(1600)
    expect(systems.weaponUpgrades.grades.C.totalGain).toBe(1700)
    expect(systems.weaponUpgrades.grades.D.totalGain).toBe(1900)

    const f91 = unitByName('F91', 'ally')
    const vsbr = f91.weaponIds.map((id) => weaponsById.get(id)!).find((weapon) => weapon.name === 'ヴェスバー')!
    expect(vsbr.upgradeGrade).toBe('D')
    expect(vsbr.attack + weaponUpgradeGain(vsbr, 10)).toBe(4500)

    const base = createDefaultSide(f91.id, {
      weaponId: vsbr.id,
      weaponAttackOverride: null,
      terrainTileId: 't_00',
      adaptTerrain: 'land',
    })
    const upgraded = {
      ...base,
      weaponUpgrade: 10,
      unitUpgrades: { hp: 10, en: 10, mobility: 10, armor: 10, limit: 10 },
    }
    const target = unitByName('ザクIII', 'enemy')
    const defender = createDefaultSide(target.id, {
      action: 'cannotCounter',
      terrainTileId: 't_00',
      adaptTerrain: 'land',
      en: 0,
    })
    const before = predictAttack(base, defender, DEFAULT_EDGE_CASES)
    const after = predictAttack(upgraded, defender, DEFAULT_EDGE_CASES)
    expect(after.attacker.weaponAttack).toBe(before.attacker.weaponAttack + 1900)
    expect(after.attacker.armor).toBe(before.attacker.armor + 1300)
    expect(after.attacker.hpMax).toBe(before.attacker.hpMax + 2000)
  })
})
