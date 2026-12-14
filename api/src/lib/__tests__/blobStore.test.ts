import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readFamilyTree, TreeStorageError } from '../blobStore';

describe('readFamilyTree', () => {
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

  it('throws 500 when neither BLOB_CONNECTION_STRING nor LOCAL_DATA_FILE is available', async () => {
    await expect(readFamilyTree({})).rejects.toMatchObject({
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
