export const PEST_STORAGE = Symbol('PEST_STORAGE');

export interface PestStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string | null;
}
