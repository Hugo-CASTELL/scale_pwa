// Renders the PNG icons in public/ from the SVGs next to them. Run `pnpm icons` after
// changing an SVG, and commit the PNGs: the build only copies them.
//   favicon.svg        browser tab (drawn for 16-32 px), plus a 48 px PNG for old browsers
//   icon.svg           rounded corners: the manifest's "any" icons (Android, desktop installs)
//   icon-maskable.svg  full bleed: Android crops it to its own shape, iOS rounds it itself
import sharp from 'sharp'

const pub = new URL('../public/', import.meta.url)
const icons = [
  ['favicon.svg', 'favicon-48.png', 48],
  ['icon.svg', 'pwa-192.png', 192],
  ['icon.svg', 'pwa-512.png', 512],
  ['icon-maskable.svg', 'maskable-512.png', 512],
  ['icon-maskable.svg', 'apple-touch-icon.png', 180],
]

for (const [source, target, size] of icons) {
  const path = new URL(source, pub).pathname
  // Rasterised right at the target size (sharp reads an SVG at 72 dpi), not scaled down: sharper.
  const { width } = await sharp(path).metadata()
  await sharp(path, { density: (72 * size) / width })
    .resize(size, size)
    .png()
    .toFile(new URL(target, pub).pathname)
  console.log(`${target} (${size}px) from ${source}`)
}
