/**
 * Pure, zero-dependency ZIP archive encoder & safe decoder for ValdevraCMS Pro
 * external plugin and theme bundles.
 *
 * Security invariants:
 * - Rejects zip-slip path traversal (`..`, leading `/`, backslashes, drive prefixes, NUL bytes).
 * - Enforces strict file count, per-file size, and total uncompressed size caps.
 * - Supports Store (method 0) and Deflate-Raw (method 8 via Web DecompressionStream).
 */

export interface ZipEntryInput {
  path: string;
  content: string | Uint8Array;
}

export interface ExtractedZipFile {
  relativePath: string;
  content: string;
  sizeBytes: number;
  isText: boolean;
}

export interface ZipExtractionLimits {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
}

export const DEFAULT_ZIP_MAX_FILES = 64;
export const DEFAULT_ZIP_MAX_FILE_BYTES = 512 * 1024; // 512 KB
export const DEFAULT_ZIP_MAX_TOTAL_BYTES = 4 * 1024 * 1024; // 4 MB

const TEXT_FILE_RE = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|css|txt|svg|html|yml|yaml|d\.ts)$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

// Precompute IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (CRC32_TABLE[(c ^ bytes[i]!) & 0xff]!) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Validates and normalizes a relative archive path. Returns null if unsafe (zip-slip).
 */
export function sanitizeArchiveEntryPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes('\0')) return null;
  if (rawPath.includes('\\')) return null;
  if (rawPath.startsWith('/') || /^[a-zA-Z]:/.test(rawPath)) return null;

  const trimmed = rawPath.replace(/\/+$/, '');
  if (!trimmed) return null;

  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return null;
    if (/[\x00-\x1f]/.test(seg)) return null;
  }

  return segments.join('/');
}

/**
 * Builds a standards-compliant uncompressed (STORE) ZIP archive from text/binary entries.
 * Safe for both browser downloads and Node.js testing without external dependencies.
 */
export function createZipArchive(entries: ZipEntryInput[]): Uint8Array {
  interface RecordMeta {
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc: number;
    localHeaderOffset: number;
  }

  const normalized: RecordMeta[] = [];
  let localTotalSize = 0;
  let centralTotalSize = 0;

  for (const entry of entries) {
    const safePath = sanitizeArchiveEntryPath(entry.path);
    if (!safePath) {
      throw new Error(`Unsafe archive entry path rejected: "${entry.path}"`);
    }
    const nameBytes = textEncoder.encode(safePath);
    const dataBytes =
      typeof entry.content === 'string' ? textEncoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    normalized.push({
      nameBytes,
      dataBytes,
      crc,
      localHeaderOffset: localTotalSize,
    });
    localTotalSize += 30 + nameBytes.length + dataBytes.length;
    centralTotalSize += 46 + nameBytes.length;
  }

  const endRecordSize = 22;
  const output = new Uint8Array(localTotalSize + centralTotalSize + endRecordSize);
  const view = new DataView(output.buffer);

  // Write local file headers + file data
  let offset = 0;
  for (const rec of normalized) {
    view.setUint32(offset, 0x04034b50, true); // Local file header signature
    view.setUint16(offset + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(offset + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(offset + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 10, 0, true); // Mod time
    view.setUint16(offset + 12, 0x5921, true); // Mod date (2024-09-01)
    view.setUint32(offset + 14, rec.crc, true);
    view.setUint32(offset + 18, rec.dataBytes.length, true); // Compressed size
    view.setUint32(offset + 22, rec.dataBytes.length, true); // Uncompressed size
    view.setUint16(offset + 26, rec.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true); // Extra field length
    output.set(rec.nameBytes, offset + 30);
    output.set(rec.dataBytes, offset + 30 + rec.nameBytes.length);
    offset += 30 + rec.nameBytes.length + rec.dataBytes.length;
  }

  // Write central directory headers
  const centralDirOffset = offset;
  for (const rec of normalized) {
    view.setUint32(offset, 0x02014b50, true); // Central directory signature
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed
    view.setUint16(offset + 8, 0x0800, true); // UTF-8 filename flag
    view.setUint16(offset + 10, 0, true); // Compression method: STORE
    view.setUint16(offset + 12, 0, true); // Mod time
    view.setUint16(offset + 14, 0x5921, true); // Mod date
    view.setUint32(offset + 16, rec.crc, true);
    view.setUint32(offset + 20, rec.dataBytes.length, true);
    view.setUint32(offset + 24, rec.dataBytes.length, true);
    view.setUint16(offset + 28, rec.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true); // Extra length
    view.setUint16(offset + 32, 0, true); // Comment length
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal attrs
    view.setUint32(offset + 38, 0, true); // External attrs
    view.setUint32(offset + 42, rec.localHeaderOffset, true);
    output.set(rec.nameBytes, offset + 46);
    offset += 46 + rec.nameBytes.length;
  }

  // End of central directory record (EOCD)
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, normalized.length, true);
  view.setUint16(offset + 10, normalized.length, true);
  view.setUint32(offset + 12, centralTotalSize, true);
  view.setUint32(offset + 16, centralDirOffset, true);
  view.setUint16(offset + 20, 0, true);

  return output;
}

async function inflateRawWithLimit(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Deflate-compressed ZIP extraction requires DecompressionStream support.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`Archive entry exceeds maximum allowed uncompressed size (${maxBytes} bytes).`);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return merged;
}

/**
 * Safely parses and extracts files from a ZIP archive byte buffer.
 * Supports Store (0) and Deflate-Raw (8) entries, ignoring `__MACOSX/` metadata folders.
 */
export async function extractZipArchive(
  bytes: Uint8Array,
  limits: ZipExtractionLimits = {}
): Promise<ExtractedZipFile[]> {
  const maxFiles = limits.maxFiles ?? DEFAULT_ZIP_MAX_FILES;
  const maxFileBytes = limits.maxFileBytes ?? DEFAULT_ZIP_MAX_FILE_BYTES;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_ZIP_MAX_TOTAL_BYTES;

  if (bytes.byteLength < 22) {
    throw new Error('Invalid ZIP file: archive is too small.');
  }
  if (bytes.byteLength > maxTotalBytes * 2) {
    throw new Error(`ZIP archive exceeds maximum accepted upload size.`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (EOCD) scanning backwards up to 64KB comment window
  const searchStart = Math.max(0, bytes.byteLength - 22 - 65535);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= searchStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP file: missing end-of-central-directory signature.');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new Error('Invalid ZIP file: corrupted central directory bounds.');
  }

  const extracted: ExtractedZipFile[] = [];
  let cursor = centralDirOffset;
  let runningTotalBytes = 0;

  for (let idx = 0; idx < entryCount; idx++) {
    if (cursor + 46 > centralDirOffset + centralDirSize) {
      throw new Error('Invalid ZIP file: truncated central directory entry.');
    }
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('Invalid ZIP file: invalid central directory header signature.');
    }

    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const rawName = textDecoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    // Skip directories and macOS resource fork junk
    if (rawName.endsWith('/') || rawName.startsWith('__MACOSX/') || rawName.endsWith('/.DS_Store') || rawName === '.DS_Store') {
      continue;
    }

    if (flags & 0x01) {
      throw new Error(`Encrypted ZIP entries are not supported ("${rawName}").`);
    }

    const safePath = sanitizeArchiveEntryPath(rawName);
    if (!safePath) {
      throw new Error(`Unsafe path traversal entry blocked in ZIP archive: "${rawName}".`);
    }

    if (extracted.length >= maxFiles) {
      throw new Error(`ZIP archive exceeds maximum allowed file count (${maxFiles} files).`);
    }

    if (uncompressedSize > maxFileBytes) {
      throw new Error(
        `Archive file "${safePath}" (${uncompressedSize} bytes) exceeds per-file limit (${maxFileBytes} bytes).`
      );
    }

    if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw new Error(`Invalid ZIP file: corrupted local header for "${safePath}".`);
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > bytes.byteLength) {
      throw new Error(`Invalid ZIP file: truncated data payload for "${safePath}".`);
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let rawData: Uint8Array;
    if (method === 0) {
      if (compressedSlice.byteLength > maxFileBytes) {
        throw new Error(`Archive file "${safePath}" exceeds per-file limit (${maxFileBytes} bytes).`);
      }
      rawData = compressedSlice;
    } else if (method === 8) {
      rawData = await inflateRawWithLimit(compressedSlice, maxFileBytes);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for "${safePath}". Use Store or Deflate.`);
    }

    runningTotalBytes += rawData.byteLength;
    if (runningTotalBytes > maxTotalBytes) {
      throw new Error(`ZIP archive exceeds total uncompressed size limit (${maxTotalBytes} bytes).`);
    }

    const isText = TEXT_FILE_RE.test(safePath);
    extracted.push({
      relativePath: safePath,
      content: isText ? textDecoder.decode(rawData) : '',
      sizeBytes: rawData.byteLength,
      isText,
    });
  }

  return extracted;
}
