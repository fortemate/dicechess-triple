// Bundle local scripts, font faces, licenses and the brand icon for file:// play.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
const file = (path) => readFileSync(join('dist', path))
const read = (path) => file(path).toString('utf8')
function data(path, type) {
  return 'data:' + type + ';base64,' + file(path).toString('base64')
}
const notices = read('notices.txt').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const html = read('index.html')
  .replace('<body ', '<body data-standalone ')
  .replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/, (_, path) => {
    const css = read(path).replace(
      /url\(["']?(?:\.\/)?([^"')]+\.woff2?)["']?\)/g,
      (_, name) => 'url(' + data('assets/' + name, 'font/' + extname(name).slice(1)) + ')',
    )
    return '<style>' + css + '</style>'
  })
  .replace(
    /<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/,
    (_, path) =>
      '<script type="module">' +
      read(path).replace(/<\/script/gi, String.raw`<\/script`) +
      '</script>',
  )
  .replaceAll('./die.svg', () => data('die.svg', 'image/svg+xml'))
  .replace('href="./notices.txt" target="_blank" rel="noopener"', 'href="#licenses"')
  .replace(
    '</body>',
    () =>
      '<dialog id="licenses"><form method="dialog"><button class="tool">Close licenses</button></form><pre style="white-space:pre-wrap">' +
      notices +
      '</pre></dialog><script>document.querySelector(\'a[href="#licenses"]\').onclick=e=>{e.preventDefault();document.getElementById("licenses").showModal()}</script></body>',
  )
if (/(?:href|src)="\.\/assets|(?:href|src)="\.\/die.svg/.test(html))
  throw new Error('Unbundled asset')
writeFileSync('dist/Triple-Rush.html', html)
