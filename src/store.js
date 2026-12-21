import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

/** Small JSON files in ./data. Written to a temp file first so a crash can't corrupt them. */
export function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.dataDir, name), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw new Error(`${name} in ${config.dataDir} is unreadable: ${err.message}`);
  }
}

export function writeJson(name, value) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const file = path.join(config.dataDir, name);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(value));
  fs.renameSync(`${file}.tmp`, file);
}
