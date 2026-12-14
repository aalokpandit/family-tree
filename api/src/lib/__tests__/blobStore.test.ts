import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readFamilyTree, TreeStorageError, writeFamilyTree } from '../blobStore';

describe('readFamilyTree and writeFamilyTree', () => {
  it('reads local sample JSON when LOCAL_DATA_FILE is configured outside Azure', async () => {
    const samplePath = path.resolve(process.cwd(), '../data/sample-tree.json');
    const result = await readFamilyTree({
      LOCAL_DATA_FILE: samplePath,
    });
    expect(result.source).toBe('local');
    const parsed = JSON.parse(result.body) as { schemaVersion: number; indis: unknown[] };
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.indis.length).toBe(12);
  });

  it('writes and reads back local JSON file via writeFamilyTree', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'family-tree-test-'));
    const targetFile = path.join(tmpDir, 'nested', 'tree.json');
    const payload = JSON.stringify({
      schemaVersion: 1,
      meta: { title: 'Temp Tree', defaultRootId: 'I1' },
      indis: [{ id: 'I1', firstName: 'Jane', lastName: 'Doe', sex: 'F' }],
      fams: [],
    });

    try {
      const writeRes = await writeFamilyTree({ LOCAL_DATA_FILE: targetFile }, payload);
      expect(writeRes.source).toBe('local');
      expect(writeRes.etag).toBeTruthy();

      const readRes = await readFamilyTree({ LOCAL_DATA_FILE: targetFile });
      expect(JSON.parse(readRes.body).meta.title).toBe('Temp Tree');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws 500 when neither BLOB_CONNECTION_STRING nor LOCAL_DATA_FILE is available', async () => {
    await expect(readFamilyTree({})).rejects.toMatchObject({
      name: 'TreeStorageError',
      statusCode: 500,
    });
    await expect(writeFamilyTree({}, '{}')).rejects.toMatchObject({
      name: 'TreeStorageError',
      statusCode: 500,
    });
  });

  it('ignores LOCAL_DATA_FILE when WEBSITE_SITE_NAME is set', async () => {
    await expect(
      readFamilyTree({
        LOCAL_DATA_FILE: '../data/sample-tree.json',
        WEBSITE_SITE_NAME: 'prod-swa',
      }),
    ).rejects.toBeInstanceOf(TreeStorageError);
  });
});
