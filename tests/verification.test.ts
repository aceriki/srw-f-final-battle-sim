import { describe, expect, it } from 'vitest'
import { computeVerificationDamage, predictAttack } from '../src/engine/battle'
import { systems } from '../src/engine/data'
import { verificationPreset } from '../src/engine/presets'
import { DEFAULT_EDGE_CASES } from '../src/engine/types'

function gradeMultiplier(grade: string): number {
  if (grade === 'A') return 1.2
  if (grade === 'B') return 1
  if (grade === 'C') return 0.8
  if (grade === 'D') return 0.6
  return 0
}

describe('PS1 in-game verification cases', () => {
  for (const verification of systems.verificationCases) {
    it(`${verification.id} deals exact damage ${verification.expected.damage}`, () => {
      const result = computeVerificationDamage({
        weaponAttack: verification.attacker.weaponAttack,
        weaponAdapt: 1,
        pilotAttack: verification.attacker.pilotAttackStat,
        morale: verification.attacker.morale,
        terrainAdapt: gradeMultiplier(verification.attacker.combinedTerrainGrade),
        armor: verification.defender.armor,
        defenderMorale: verification.defender.morale,
        defenderAdapt: gradeMultiplier(verification.defender.combinedTerrainGrade),
        terrainDamageFactor: (100 - verification.defender.terrainDamageReduction) / 100,
        syncRate: verification.attacker.syncRate,
      })

      expect(Math.abs(result.attackPower - verification.expected.attackPower)).toBeLessThanOrEqual(
        verification.expected.tolerance,
      )
      expect(Math.abs(result.defensePower - verification.expected.defensePower)).toBeLessThanOrEqual(
        verification.expected.tolerance,
      )
      expect(Math.abs(result.damage - verification.expected.damage)).toBeLessThanOrEqual(
        verification.expected.tolerance,
      )
      if (verification.expected.syncAdjustedAttackStat != null) {
        expect(result.syncAdjustedAttackStat).toBeCloseTo(verification.expected.syncAdjustedAttackStat, 5)
      }

      const preset = verificationPreset(verification.id)
      const predicted = predictAttack(preset.attacker, preset.defender, DEFAULT_EDGE_CASES)
      expect(predicted.prediction.damageOnHit).toBe(verification.expected.damage)
      if (verification.expected.barrierBlocked === false) {
        expect(predicted.prediction.nullified).toBe(false)
      }
    })
  }
})
