export interface Rng {
  next(): number
  nextInt(maxExclusive: number): number
}

export function mulberry32(seed: number): Rng {
  let state = seed >>> 0
  return {
    next() {
      state += 0x6d2b79f5
      let t = state
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
    nextInt(maxExclusive: number) {
      return Math.floor(this.next() * maxExclusive)
    },
  }
}

export function systemRng(): Rng {
  return {
    next() {
      return Math.random()
    },
    nextInt(maxExclusive: number) {
      return Math.floor(Math.random() * maxExclusive)
    },
  }
}

/** Documented F hit test: (rand * 0x64) >> 16 + Hit% + 1 > 0x64. 0% and 100% skip RNG. */
export function rollHit(hitRate: number, rng: Rng): boolean {
  if (hitRate >= 100) return true
  if (hitRate <= 0) return false
  const rand = rng.nextInt(65536)
  return ((rand * 0x64) >> 16) + hitRate + 1 > 0x64
}

export function rollCrit(critRate: number, rng: Rng): boolean {
  if (critRate >= 100) return true
  if (critRate <= 0) return false
  const rand = rng.nextInt(65536)
  return ((rand * 100) >> 16) + critRate + 1 > 100
}

/** Skill roll used by 切り払い / シールド防御: (rand >> 12) + level + 1 > 0x10, with PS1 Lv9 overrides applied by caller. */
export function rollSkill(level: number, rng: Rng): boolean {
  if (level <= 0) return false
  if (level >= 9) return true
  const rand = rng.nextInt(65536)
  return (rand >> 12) + level + 1 > 0x10
}

export function rollBunshin(rng: Rng): boolean {
  const rand = rng.nextInt(65536)
  return (rand >> 15) + 2 > 2
}

export function rollChance(probability: number, rng: Rng): boolean {
  if (probability >= 1) return true
  if (probability <= 0) return false
  return rng.next() < probability
}
