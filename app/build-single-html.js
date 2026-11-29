'use strict'

const { readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const catalog = require('../miniprogram/data/phrases')

if (!process.argv[2]) throw new Error('Usage: node app/build-single-html.js <output-html>')
const output = path.resolve(process.argv[2])
const root = path.join(__dirname, '..')
const mini = path.join(root, 'miniprogram')
const web = path.join(root, 'app', 'web')
const read = (directory, file) => readFileSync(path.join(directory, file), 'utf8')

const imageFiles = [
  ...catalog.scenes.map(({ image }) => path.basename(image)),
  'guide-tap.png',
  'guide-pass.png',
  'guide-reply.png',
]
const imageData = new Map(imageFiles.map((file) => {
  const bytes = readFileSync(path.join(mini, 'assets', file))
  return [file, `data:image/png;base64,${bytes.toString('base64')}`]
}))

function inlineImages(source) {
  let result = source
  for (const [file, dataUrl] of imageData) {
    result = result
      .replaceAll(`/assets/${file}`, dataUrl)
      .replaceAll(`assets/${file}`, dataUrl)
  }
  return result
}

const baseStyle = read(mini, 'app.wxss')
  .replace('page {', 'html, body {')
  .replace('view, scroll-view, button, input, textarea, image {', '* {')
  .replace('button.button-hover', 'button:active')
const style = [baseStyle, read(mini, 'pages/index/index.wxss'), read(web, 'app.css')].join('\n')
  .replaceAll('</style', '<\\/style')
const appSource = read(web, 'app.js').replaceAll('</script', '<\\/script')
const logic = read(mini, 'pages/index/index.js')
const bundleSource = `window.mountZhiyin(function (Page, wx, require) {\n${logic}\n}, ${JSON.stringify(catalog)})\n`
  .replaceAll('</script', '<\\/script')

let html = read(web, 'index.html')
html = html
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`)
  .replace(/<link rel="stylesheet" href="style\.css">/, `<style>\n${style}\n</style>`)
  .replace(/\s*<script defer src="app\.js"><\/script>/, '')
  .replace(/\s*<script defer src="bundle\.js"><\/script>/, '')
html = inlineImages(html)
html = html.replace('</body>', `<script>\n${inlineImages(appSource)}\n</script>\n<script>\n${inlineImages(bundleSource)}\n</script>\n</body>`)

writeFileSync(output, html)
