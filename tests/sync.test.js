const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildAll } = require('../scripts/build-workflows.js');

test('workflow files hold exactly the tested code', () => {
  for (const [file, content] of Object.entries(buildAll('PUT-YOUR-SHEET-ID-HERE'))) {
    const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '../workflows', file), 'utf8'));
    assert.deepEqual(saved, JSON.parse(JSON.stringify(content)), `${file} is old. Run: node scripts/build-workflows.js`);
  }
});
test('every link points to a real step', () => {
  for (const [file, flow] of Object.entries(buildAll('x'))) {
    const names = new Set(flow.nodes.map((n) => n.name));
    assert.equal(names.size, flow.nodes.length, file);
    for (const [from, { main }] of Object.entries(flow.connections)) {
      for (const link of [{ node: from }, ...main.flat()]) assert.ok(names.has(link.node), `${file}: ${link.node}`);
    }
    for (const [, name] of JSON.stringify(flow).matchAll(/\$\('([^']+)'\)/g)) assert.ok(names.has(name), `${file}: ${name}`);
  }
});
