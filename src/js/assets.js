// Resolve PNGs in src/assets through Vite so they are fingerprinted and
// shipped with production builds (a raw `/src/assets/...` URL only works in dev).
const images = import.meta.glob('../assets/*.png', { eager: true, import: 'default' })

export const assetUrl = (name) => images[`../assets/${name}.png`]
