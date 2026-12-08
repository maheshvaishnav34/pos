import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  FileStoragePort,
  StoredFileMetadata,
  UploadedBinaryFile,
} from '../interfaces/menu-storage.interface.js';

const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

function matchesImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) {
    return false;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

@Injectable()
export class LocalMenuFileStorageService implements FileStoragePort {
  private readonly baseDir = path.resolve(process.cwd(), 'storage', 'uploads', 'menu');

  async saveMenuImage(
    businessId: string,
    itemId: string,
    file: UploadedBinaryFile,
  ): Promise<StoredFileMetadata> {
    if (!file || !Buffer.isBuffer(file.buffer) || file.size <= 0) {
      throw new BadRequestException('A valid non-empty image file is required');
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new BadRequestException('Uploaded image exceeds the maximum allowed size of 2 MB');
    }

    const normalizedMime = file.mimetype.toLowerCase().trim();
    const ext = ALLOWED_MIME_TYPES.get(normalizedMime);
    if (!ext) {
      throw new BadRequestException('Only JPEG, PNG, and WEBP image formats are allowed');
    }

    if (!matchesImageMagicBytes(file.buffer, normalizedMime)) {
      throw new BadRequestException(
        'Uploaded file binary signature does not match declared MIME type',
      );
    }

    const safeFileName = `${randomUUID()}${ext}`;
    const relativeKey = path.posix.join(businessId, itemId, safeFileName);
    const fullDir = path.join(this.baseDir, businessId, itemId);
    const fullPath = path.join(fullDir, safeFileName);

    await fs.mkdir(fullDir, { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    return {
      url: `/uploads/menu/${relativeKey}`,
      storageKey: relativeKey,
      mimeType: normalizedMime,
      sizeBytes: file.size,
      originalName: path.basename(file.originalname).slice(0, 120),
    };
  }

  async deleteFile(storageKey: string): Promise<void> {
    const resolved = path.resolve(this.baseDir, storageKey);
    if (!resolved.startsWith(this.baseDir)) {
      return;
    }
    try {
      await fs.unlink(resolved);
    } catch {
      // Ignore already missing files cleanly
    }
  }
}
