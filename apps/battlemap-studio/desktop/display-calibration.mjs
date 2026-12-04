import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {atomicJson} from './assets.mjs';

// The same hardware may report different logical sizes after a macOS
// resolution or rotation change. Measurements use logical pixels per mm.
export function displayModeKey(display) {
  return JSON.stringify([String(display.id),display.width,display.height,display.scaleFactor ?? 1,display.rotation ?? 0]);
}

export async function displayCalibrations(dataDir) {
  const file = path.join(dataDir, 'display-calibration.json');
  let entries = {};
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    if (saved.version !== 1 || !saved.entries || typeof saved.entries !== 'object' || Array.isArray(saved.entries)
        || Object.values(saved.entries).some(v => !Number.isFinite(v) || v < 0.1 || v > 100)) {
      throw new Error('INVALID_DISPLAY_CALIBRATION');
    }
    entries = saved.entries;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return {
    forDisplay(display) { return entries[displayModeKey(display)] ?? null; },
    async save(key, pixelsPerMm) {
      const next = {...entries,[key]:pixelsPerMm};
      await atomicJson(file, {version:1,entries:next});
      entries = next;
    }
  };
}
