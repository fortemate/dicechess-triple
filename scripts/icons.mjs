// Reuse the stopwatch from the title so Rush and Blitz are easy to tell apart.
// Run manually with Chrome installed after changing the title artwork.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const title = readFileSync('index.html', 'utf8')
const watch = title.match(/<svg\s+class="watch"[\s\S]*?<\/svg>/)?.[0]
if (!watch) throw new Error('Missing Triple Rush stopwatch')

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const [name, size, inset] of [
    ['180', 180, 8],
    ['192', 192, 8],
    ['512', 512, 8],
    ['maskable', 512, 15],
  ]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<style>
      body { margin: 0; background: radial-gradient(circle, #faf8ff, #d7ceff); }
      svg { position: absolute; inset: ${inset}% 0 0; height: ${100 - 2 * inset}%; margin: auto;
        filter: drop-shadow(0 1.4vw 0 #211d42); }
    </style>${watch}`)
    await page.screenshot({ path: 'public/rush-' + name + '.png' })
  }
} finally {
  await browser.close()
}
