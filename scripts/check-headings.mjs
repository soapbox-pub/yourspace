import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Fails when a heading, title, or button in the app says "it", or leans on a
 * vague subject. People scan these out of order, so each has to name its thing.
 */

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : entry.name.endsWith('.tsx') ? [join(dir, entry.name)] : []);

const TAGS = /<(h[1-4]|DialogTitle|button|Link)\b[^>]*>([^<{]+)</g;
const VAGUE = /\b(it|it['’]s|everything|something|things|stuff)\b/i;
const problems = [];

for (const file of files('src')) {
  // Widget text is written in the voice of somebody's page, not the app's.
  if (file.includes('templates')) continue;
  for (const [, tag, text] of readFileSync(file, 'utf8').matchAll(TAGS)) {
    if (VAGUE.test(text)) problems.push(`${file}: <${tag}> ${text.trim()}`);
  }
}

if (problems.length) {
  console.error('Name the subject in these:\n' + problems.join('\n'));
  process.exit(1);
}
