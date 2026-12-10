const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.env.DSH_INSTALL_DIR, '..');
const output = [];
const seen = new Set();

function walk(dir, depth) {
  if (depth > 6) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (output.length > 60) return;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      walk(full, depth + 1);
      continue;
    }
    if (!/\.(md|yml|yaml|json)$/i.test(entry.name)) continue;
    let size = 0;
    try { size = fs.statSync(full).size; } catch { continue; }
    if (size > 1048576) continue;
    let text;
    try { text = fs.readFileSync(full, 'utf8'); } catch { continue; }
    if (!/plugin.?market|plugin index|indexes:/i.test(text)) continue;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!/plugin.?market|indexes:|- id: plugin-market|https?:\/\/[^\s'"]*index/i.test(line)) continue;
      const key = full + ':' + (i + 1);
      if (seen.has(key)) continue;
      seen.add(key);
      output.push(full + ':' + (i + 1) + ': ' + line.trim().slice(0, 200));
      if (output.length > 60) return;
    }
  }
}

walk(path.join(root, 'docs'), 0);
walk(path.join(root, 'apps'), 0);
output.push('--- scan root: ' + root);
fs.writeFileSync(path.join(__dirname, 'scan-market-docs.out.txt'), output.join('\n'), 'utf8');
