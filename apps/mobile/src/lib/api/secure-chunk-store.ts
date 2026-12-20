// ============================================================
// SMARTSHOP AI MOBILE — CHUNKED SECURE STORAGE ENGINE
// Xử lý giới hạn 2048 byte mỗi mục của Expo SecureStore trên Android/iOS
// Không phụ thuộc trực tiếp vào react-native để kiểm thử 100% bằng Node
// ============================================================

export const SECURE_CHUNK_MAX_BYTES = 1800;
export const SECURE_MAX_TOTAL_BYTES = 16_384;

export interface RawKeyValueBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface SafeSessionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).byteLength;
}

/** Chia chuỗi UTF-8 thành các đoạn không vượt quá maxBytes mà không làm gãy ký tự đa byte. */
export function splitUtf8ByByteLimit(input: string, maxBytes = SECURE_CHUNK_MAX_BYTES): string[] {
  if (input.length === 0) return [''];
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const codePoint of input) {
    const cpBytes = encoder.encode(codePoint).byteLength;
    if (currentBytes + cpBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = codePoint;
      currentBytes = cpBytes;
    } else {
      current += codePoint;
      currentBytes += cpBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function metaKey(key: string): string {
  return `${key}__chunks`;
}

function partKey(key: string, index: number): string {
  return `${key}__part_${index}`;
}

export function createChunkedSecureStorage(backend: RawKeyValueBackend): SafeSessionStorage {
  async function clearChunks(key: string): Promise<void> {
    const rawMeta = await backend.getItem(metaKey(key)).catch(() => null);
    const count = rawMeta ? Number(rawMeta) : 0;
    if (Number.isInteger(count) && count > 0 && count <= 32) {
      for (let i = 0; i < count; i += 1) {
        await backend.deleteItem(partKey(key, i)).catch(() => {});
      }
    }
    await backend.deleteItem(metaKey(key)).catch(() => {});
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const rawMeta = await backend.getItem(metaKey(key));
      if (rawMeta !== null) {
        const count = Number(rawMeta);
        if (!Number.isInteger(count) || count <= 0 || count > 32) {
          await clearChunks(key);
          await backend.deleteItem(key).catch(() => {});
          return null;
        }
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const piece = await backend.getItem(partKey(key, i));
          if (piece === null) {
            // Dữ liệu phân mảnh bị thiếu hoặc hỏng -> fail-closed
            await clearChunks(key);
            return null;
          }
          parts.push(piece);
        }
        return parts.join('');
      }
      return backend.getItem(key);
    },

    async setItem(key: string, value: string): Promise<void> {
      const totalBytes = utf8ByteLength(value);
      if (totalBytes > SECURE_MAX_TOTAL_BYTES) {
        throw new Error(
          `Dữ liệu phiên vượt giới hạn an toàn SecureStore (${totalBytes} > ${SECURE_MAX_TOTAL_BYTES} byte).`
        );
      }

      await clearChunks(key);

      if (totalBytes <= SECURE_CHUNK_MAX_BYTES) {
        await backend.setItem(key, value);
        return;
      }

      await backend.deleteItem(key).catch(() => {});
      const parts = splitUtf8ByByteLimit(value, SECURE_CHUNK_MAX_BYTES);
      for (let i = 0; i < parts.length; i += 1) {
        await backend.setItem(partKey(key, i), parts[i]);
      }
      await backend.setItem(metaKey(key), String(parts.length));
    },

    async removeItem(key: string): Promise<void> {
      await clearChunks(key);
      await backend.deleteItem(key).catch(() => {});
    },
  };
}
