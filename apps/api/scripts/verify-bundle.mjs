import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'apps/web/dist');

if (!fs.existsSync(distDir)) {
  console.error('FAIL: apps/web/dist does not exist. Run `npm run build` first.');
  process.exit(1);
}

const forbiddenPatterns = [
  /ENABLE_LOCAL_DEV_AUTH/i,
  /SESSION_SECRET/i,
  /MEDIA_TOKEN_SECRET/i,
  /BEGIN PRIVATE KEY/,
  /dev-login/i,
];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (/\.(js|html|css|json)$/i.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const files = walk(distDir);
const violations = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of forbiddenPatterns) {
    if (pattern.test(content)) {
      violations.push({ file: path.relative(distDir, file), pattern: String(pattern) });
    }
  }
}

if (violations.length > 0) {
  console.error('FAIL: Forbidden dev/secret patterns found in production bundle:', violations);
  process.exit(1);
}

console.log(`PASS: Verified ${files.length} production bundle files contain no dev bypasses or server secrets.`);
