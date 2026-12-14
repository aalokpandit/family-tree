import fs from 'node:fs/promises';
import path from 'node:path';
import { BlobServiceClient } from '@azure/storage-blob';

export interface TreeBlobResult {
  body: string;
  etag?: string;
  source: 'blob' | 'local';
}

export interface TreeWriteResult {
  etag?: string;
  source: 'blob' | 'local';
}

export class TreeStorageError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'TreeStorageError';
    this.statusCode = statusCode;
  }
}

async function streamToString(readable: NodeJS.ReadableStream | undefined): Promise<string> {
  if (!readable) {
    return '';
  }
  const chunks: Buffer[] = [];
  for await (const chunk of readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readFamilyTree(env: NodeJS.ProcessEnv): Promise<TreeBlobResult> {
  const connectionString = env.BLOB_CONNECTION_STRING?.trim();
  const containerName = env.BLOB_CONTAINER_NAME?.trim() || 'family-data';
  const blobName = env.BLOB_TREE_NAME?.trim() || 'tree.json';

  if (connectionString) {
    const serviceClient = BlobServiceClient.fromConnectionString(connectionString);
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);

    try {
      const downloadResponse = await blobClient.download();
      const body = await streamToString(downloadResponse.readableStreamBody);
      JSON.parse(body);
      return {
        body,
        etag: downloadResponse.etag,
        source: 'blob',
      };
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : undefined;
      if (statusCode === 404) {
        throw new TreeStorageError(
          `Family tree blob "${blobName}" was not found in container "${containerName}".`,
          404,
        );
      }
      if (err instanceof SyntaxError) {
        throw new TreeStorageError('Stored family tree blob does not contain valid JSON.', 500);
      }
      throw new TreeStorageError('Failed to retrieve family tree from Blob Storage.', 502);
    }
  }

  const isAzureHosted = Boolean(env.WEBSITE_SITE_NAME);
  const localDataFile = env.LOCAL_DATA_FILE?.trim();
  if (!isAzureHosted && localDataFile) {
    const resolvedPath = path.resolve(process.cwd(), localDataFile);
    try {
      const body = await fs.readFile(resolvedPath, 'utf8');
      JSON.parse(body);
      return {
        body,
        etag: '"local-file"',
        source: 'local',
      };
    } catch (err: unknown) {
      if (err instanceof SyntaxError) {
        throw new TreeStorageError('Local family tree file does not contain valid JSON.', 500);
      }
      throw new TreeStorageError(`Failed to read local family tree file at ${resolvedPath}.`, 404);
    }
  }

  throw new TreeStorageError(
    'Storage is not configured. Set BLOB_CONNECTION_STRING in Application Settings.',
    500,
  );
}

export async function writeFamilyTree(
  env: NodeJS.ProcessEnv,
  jsonBody: string,
  expectedEtag?: string,
): Promise<TreeWriteResult> {
  const connectionString = env.BLOB_CONNECTION_STRING?.trim();
  const containerName = env.BLOB_CONTAINER_NAME?.trim() || 'family-data';
  const blobName = env.BLOB_TREE_NAME?.trim() || 'tree.json';

  if (connectionString) {
    const serviceClient = BlobServiceClient.fromConnectionString(connectionString);
    const containerClient = serviceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);

    try {
      const uploadResponse = await blockBlobClient.upload(
        jsonBody,
        Buffer.byteLength(jsonBody, 'utf8'),
        {
          blobHTTPHeaders: {
            blobContentType: 'application/json; charset=utf-8',
          },
          conditions: expectedEtag ? { ifMatch: expectedEtag } : undefined,
        },
      );
      return {
        etag: uploadResponse.etag,
        source: 'blob',
      };
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : undefined;
      if (statusCode === 412) {
        throw new TreeStorageError(
          'Conflict: the family tree was updated by someone else. Please reload and try again.',
          409,
        );
      }
      throw new TreeStorageError('Failed to write family tree to Blob Storage.', 502);
    }
  }

  const isAzureHosted = Boolean(env.WEBSITE_SITE_NAME);
  const localDataFile = env.LOCAL_DATA_FILE?.trim();
  if (!isAzureHosted && localDataFile) {
    const resolvedPath = path.resolve(process.cwd(), localDataFile);
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, jsonBody, 'utf8');
    return {
      etag: `"local-file-${Date.now()}"`,
      source: 'local',
    };
  }

  throw new TreeStorageError(
    'Storage is not configured. Set BLOB_CONNECTION_STRING in Application Settings.',
    500,
  );
}
