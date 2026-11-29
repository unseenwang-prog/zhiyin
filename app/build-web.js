'use strict'

const { copyFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const catalog = require('../miniprogram/data/phrases')

if (!process.argv[2]) throw new Error('Usage: node app/build-web.js <output-directory>')
const output = path.resolve(process.argv[2])
const mini = path.join(__dirname, '..', 'miniprogram')
const web = path.join(__dirname, 'web')
const read = (directory, file) => readFileSync(path.join(directory, file), 'utf8')

mkdirSync(path.join(output, 'assets'), { recursive: true })
for (const file of ['index.html', 'app.js']) copyFileSync(path.join(web, file), path.join(output, file))
for (const file of [...catalog.scenes.map(({ image }) => path.basename(image)), 'guide-tap.png', 'guide-pass.png', 'guide-reply.png']) {
  copyFileSync(path.join(mini, 'assets', file), path.join(output, 'assets', file))
}

const baseStyle = read(mini, 'app.wxss')
  .replace('page {', 'html, body {')
  .replace('view, scroll-view, button, input, textarea, image {', '* {')
  .replace('button.button-hover', 'button:active')
const style = [baseStyle, read(mini, 'pages/index/index.wxss'), read(web, 'app.css')].join('\n')
writeFileSync(path.join(output, 'style.css'), style)

const logic = read(mini, 'pages/index/index.js')
writeFileSync(path.join(output, 'bundle.js'), `window.mountZhiyin(function (Page, wx, require) {\n${logic}\n}, ${JSON.stringify(catalog)})\n`)
