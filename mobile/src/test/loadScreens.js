const { readdirSync } = require('node:fs')
const { join } = require('node:path')

const folder = join(__dirname, '../../app')
for (const file of readdirSync(folder, { recursive: true })) {
  if (file.endsWith('.tsx')) require(join(folder, file))
}
