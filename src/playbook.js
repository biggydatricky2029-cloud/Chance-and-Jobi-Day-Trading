import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';

const dir = path.join(ROOT, 'knowledge');

/** Each guide is a Markdown file: "# Title", then "> one-line summary", then the body. */
export const guides = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((file) => {
    const body = fs.readFileSync(path.join(dir, file), 'utf8');
    return {
      id: file.replace(/^\d+-/, '').replace(/\.md$/, ''),
      title: body.match(/^# (.+)$/m)?.[1] ?? file,
      summary: body.match(/^> (.+)$/m)?.[1] ?? '',
      body,
    };
  });

export const guide = (id) => guides.find((g) => g.id === id);
