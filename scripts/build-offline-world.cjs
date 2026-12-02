const fs = require('node:fs');
const path = require('node:path');
const serialize = require('../offline-world-format.js');
const root = path.join(__dirname, '..');
const world = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
fs.writeFileSync(path.join(root, 'offline-world-sections.js'), serialize(world));
