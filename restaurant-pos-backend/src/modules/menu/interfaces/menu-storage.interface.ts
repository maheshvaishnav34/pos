export const FILE_STORAGE_PORT = Symbol('FILE_STORAGE_PORT');

export interface UploadedBinaryFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface StoredFileMetadata {
  url: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}

export interface FileStoragePort {
  saveMenuImage(
    businessId: string,
    itemId: string,
    file: UploadedBinaryFile,
  ): Promise<StoredFileMetadata>;
  deleteFile(storageKey: string): Promise<void>;
}
