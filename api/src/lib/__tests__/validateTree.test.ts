import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateFamilyTreeData } from '../validateTree';

describe('validateFamilyTreeData', () => {
  it('accepts valid sample-tree.json', () => {
    const samplePath = path.resolve(process.cwd(), '../data/sample-tree.json');
    const sample = JSON.parse(fs.readFileSync(samplePath, 'utf8')) as unknown;
    const res = validateFamilyTreeData(sample);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('rejects duplicate IDs, missing defaultRootId, and asymmetric links', () => {
    const invalid = {
      schemaVersion: 1,
      meta: { title: 'Broken', defaultRootId: 'I99' },
      indis: [
        { id: 'I1', firstName: 'A', lastName: 'B', sex: 'M', famc: 'F1', fams: [] },
        { id: 'I1', firstName: 'C', lastName: 'D', sex: 'F' },
      ],
      fams: [{ id: 'F1', husb: 'I1', wife: null, children: [] }],
    };
    const res = validateFamilyTreeData(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('duplicate individual ID'))).toBe(true);
    expect(res.errors.some((e) => e.includes('defaultRootId'))).toBe(true);
    expect(res.errors.some((e) => e.includes('does not list "I1" in family children'))).toBe(true);
  });
});
