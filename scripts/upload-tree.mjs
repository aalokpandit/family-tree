import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTreeFile } from './validate-tree.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

async function main() {
  const targetFile = process.argv[2];
  if (!targetFile) {
    console.error('Usage: node scripts/upload-tree.mjs <path-to-tree.json>');
    process.exit(1);
  }

  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connectionString) {
    console.error('Missing AZURE_STORAGE_CONNECTION_STRING environment variable.');
    process.exit(1);
  }

  const containerName = process.env.BLOB_CONTAINER_NAME || 'family-data';
  const blobName = process.env.BLOB_TREE_NAME || 'tree.json';

  const result = validateTreeFile(targetFile);
  if (!result.valid) {
    console.error(`Aborting upload — validation failed for ${result.filePath}:`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const require = createRequire(path.join(repoRoot, 'api', 'package.json'));
  const { BlobServiceClient } = require('@azure/storage-blob');

  const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  const uploadResponse = await blockBlobClient.upload(result.raw, Buffer.byteLength(result.raw, 'utf8'), {
    blobHTTPHeaders: {
      blobContentType: 'application/json; charset=utf-8',
    },
  });

  console.log(
    `Uploaded ${result.summary.individuals} individuals and ${result.summary.families} families to ${containerName}/${blobName} (ETag: ${uploadResponse.etag ?? 'unknown'})`,
  );
}

main().catch((err) => {
  console.error('Upload failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
