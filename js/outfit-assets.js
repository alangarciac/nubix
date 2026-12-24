// Maps outfit keys to a placeholder emoji and the image that will replace it.
// Drop a PNG named after the key into assets/outfits/ and it is picked up
// automatically; while the file is missing the emoji is shown instead.

export const OUTFIT_ASSETS = {
  'abrigo-pesado': { emoji: '🧥', label: 'Abrigo grueso' },
  'campera': { emoji: '🧥', label: 'Campera' },
  'buzo': { emoji: '👕', label: 'Buzo' },
  'remera': { emoji: '👕', label: 'Remera' },
  'short': { emoji: '🩳', label: 'Short' },
  'gorro-guantes': { emoji: '🧤', label: 'Gorro y guantes' },
  'bufanda': { emoji: '🧣', label: 'Bufanda' },
  'paraguas': { emoji: '☂️', label: 'Paraguas' },
  'impermeable': { emoji: '🌧️', label: 'Impermeable' },
  'botas': { emoji: '🥾', label: 'Botas' },
  'lentes-sol': { emoji: '🕶️', label: 'Lentes de sol' },
  'gorra': { emoji: '🧢', label: 'Gorra' },
  'cortaviento': { emoji: '🌬️', label: 'Cortaviento' }
};

export function outfitAsset(key) {
  const entry = OUTFIT_ASSETS[key] || { emoji: '👚', label: key };
  return { ...entry, key, img: `assets/outfits/${key}.png` };
}
