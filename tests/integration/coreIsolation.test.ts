import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function listTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...listTsFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('src/core architecture isolation', () => {
  it('forbids UI, DOM storage, and adapter imports inside src/core/', () => {
    const files = listTsFiles(join(process.cwd(), 'src/core'));
    expect(files.length).toBeGreaterThan(5);

    const forbiddenPatterns = [
      /from\s+['"]react['"]/,
      /from\s+['"]react-dom['"]/,
      /from\s+['"]dexie['"]/,
      /from\s+['"]fflate['"]/,
      /from\s+['"]zustand['"]/,
      /adapters\//,
      /ui\//,
      /\blocalStorage\b/,
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `${file} violated isolation rule ${pattern}`).not.toMatch(pattern);
      }
    }
  });
});
