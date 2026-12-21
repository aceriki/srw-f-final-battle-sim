const cache: Record<string, HTMLImageElement | Promise<HTMLImageElement>> = {}

export function assetUrl(fileName: string): string {
  const base = import.meta.env.BASE_URL ?? './'
  return `${base}battle-scene/assets/${fileName}`
}

export function loadBattleImage(fileName: string): Promise<HTMLImageElement> {
  const existing = cache[fileName]
  if (existing instanceof HTMLImageElement) {
    return Promise.resolve(existing)
  }
  if (existing) {
    return existing
  }
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      cache[fileName] = image
      resolve(image)
    }
    image.onerror = () => reject(new Error(`Failed to load ${fileName}`))
    image.src = assetUrl(fileName)
  })
  cache[fileName] = pending
  return pending
}

export function getCachedImage(fileName: string): HTMLImageElement | undefined {
  const value = cache[fileName]
  return value instanceof HTMLImageElement ? value : undefined
}

export function clearBattleImageCache(): void {
  for (const key of Object.keys(cache)) {
    delete cache[key]
  }
}