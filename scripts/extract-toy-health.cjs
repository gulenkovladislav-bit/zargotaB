// Package the approved generated atlas into independent transparent frames and pieces.
// Usage: node scripts/extract-toy-health.cjs atlas.png output-directory
const fs = require('node:fs'), path = require('node:path');
let sharp;
try { sharp = require('sharp'); } catch (_) { sharp = require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/sharp'); }
async function run() {
  const [source, output] = process.argv.slice(2);
  if (!source || !output) throw new Error('Supply atlas and output directory');
  const metadata = await sharp(source).metadata();
  if (metadata.width !== 1536 || metadata.height !== 1024 || !metadata.hasAlpha) throw new Error('Expected transparent 1536x1024 atlas');
  fs.mkdirSync(output, { recursive: true });
  const manifest = { size: 512, colors: {} };
  for (const [row, color] of ['red', 'violet'].entries()) {
    const frames = {};
    for (const [col, frame] of ['whole', 'split', 'scatter'].entries()) {
      const cell = await sharp(source).extract({ left: col * 512, top: row * 512, width: 512, height: 512 }).png().toBuffer();
      fs.writeFileSync(path.join(output, color + '-' + frame + '.png'), cell);
      if (!col) continue;
      const pixels = await sharp(cell).ensureAlpha().raw().toBuffer(), seen = new Uint8Array(512 * 512), labels = new Uint32Array(512 * 512), parts = [];
      let component = 0;
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
        const start = y * 512 + x;
        if (seen[start] || pixels[start * 4 + 3] < 100) continue;
        const stack = [start]; seen[start] = 1; component++;
        let minX = x, minY = y, maxX = x, maxY = y, area = 0;
        while (stack.length) {
          const p = stack.pop(), px = p % 512, py = Math.floor(p / 512); area++; labels[p] = component;
          minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
          for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
            const next = ny * 512 + nx;
            if (nx < 0 || nx >= 512 || ny < 0 || ny >= 512 || seen[next] || pixels[next * 4 + 3] < 100) continue;
            seen[next] = 1; stack.push(next);
          }
        }
        if (area > 100) parts.push({ x: Math.max(0, minX - 2), y: Math.max(0, minY - 2), w: Math.min(511, maxX + 2) - Math.max(0, minX - 2) + 1, h: Math.min(511, maxY + 2) - Math.max(0, minY - 2) + 1, component });
      }
      // Stable left-to-right order, then top-to-bottom for the loose fragments.
      parts.sort((a, b) => frame === 'split' ? a.x - b.x : a.y - b.y || a.x - b.x);
      if (parts.length !== (frame === 'split' ? 2 : 8)) throw new Error('Unexpected connected pieces: ' + color + '/' + frame);
      for (const [i, part] of parts.entries()) {
        part.file = color + '-' + (frame === 'split' ? 'half' : 'shard') + '-' + i + '.png';
        // Bounding boxes can overlap. Keep only this component and its original
        // antialiased two-pixel fringe, so a half never carries its neighbour's tip.
        const raw = Buffer.alloc(part.w * part.h * 4);
        for (let py = 0; py < part.h; py++) for (let px = 0; px < part.w; px++) {
          const x = part.x + px, y = part.y + py, at = y * 512 + x;
          let belongs = labels[at] === part.component;
          if (!labels[at]) for (let dy = -2; dy <= 2 && !belongs; dy++) for (let dx = -2; dx <= 2 && !belongs; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < 512 && ny >= 0 && ny < 512 && labels[ny * 512 + nx] === part.component) belongs = true;
          }
          if (belongs) pixels.copy(raw, (py * part.w + px) * 4, at * 4, at * 4 + 4);
        }
        await sharp(raw, { raw: { width: part.w, height: part.h, channels: 4 } }).png().toFile(path.join(output, part.file));
        delete part.component;
      }
      frames[frame] = parts;
    }
    manifest.colors[color] = frames;
  }
  fs.writeFileSync(path.join(output, 'pieces.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Saved six frames and twenty independently animated pieces to ' + output);
}
run().catch(error => { console.error(error); process.exitCode = 1; });
