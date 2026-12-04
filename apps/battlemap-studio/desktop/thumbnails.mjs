import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, rm} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';

const run = promisify(execFile);
const size = 144;

// List rows are at most 64 CSS pixels wide. Keep originals for the banner,
// full-map inspection, the brush canvas and projection.
export class Thumbnails {
  constructor(dataDir) {
    this.directory = path.join(dataDir, 'thumbnails', String(size));
    this.pending = new Map();
    this.queue = Promise.resolve();
  }

  async get(asset, source) {
    if (process.platform !== 'darwin' || Math.max(asset.width, asset.height) <= size) return null;
    const cached = path.join(this.directory, asset.id + '.png');
    try { return await readFile(cached); }
    catch (error) { if (error.code !== 'ENOENT') return null; }

    if (this.pending.has(asset.id)) return this.pending.get(asset.id);
    // A large library must not decode dozens of 4K images concurrently.
    const work = this.queue.then(async () => {
      const temporary = path.join(this.directory, randomUUID() + '.png');
      try {
        await mkdir(this.directory, {recursive:true, mode:0o700});
        await run('/usr/bin/sips', ['-Z', String(size), '-s', 'format', 'png', source, '--out', temporary], {timeout:15000});
        await rename(temporary, cached);
        return await readFile(cached);
      } catch {
        // Showing the source image remains possible if the cache is unavailable.
        return null;
      } finally {
        await rm(temporary, {force:true}).catch(() => {});
        this.pending.delete(asset.id);
      }
    });
    this.pending.set(asset.id, work);
    this.queue = work.then(() => {}, () => {});
    return work;
  }
}
