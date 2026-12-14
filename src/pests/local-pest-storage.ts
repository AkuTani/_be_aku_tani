import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { PestConfig } from './pest.config.js';
import type { PestStorage } from './pest-storage.js';

export class LocalPestStorage implements PestStorage {
  private readonly root: string;
  private readonly publicBaseUrl: string | null;

  constructor(config: PestConfig) {
    this.root = resolve(config.localStorageDir);
    this.publicBaseUrl = config.storagePublicBaseUrl;
  }

  async put(key: string, data: Buffer, _contentType: string): Promise<void> {
    const target = this.resolvePath(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolvePath(key);
    try {
      await unlink(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  publicUrl(key: string): string | null {
    if (!this.publicBaseUrl) {
      return null;
    }
    const encoded = key.split('/').map(encodeURIComponent).join('/');
    return `${this.publicBaseUrl}/${encoded}`;
  }

  private resolvePath(key: string): string {
    const target = resolve(this.root, key);
    if (!key || !target.startsWith(`${this.root}${sep}`)) {
      throw new Error(`Storage key tidak valid: ${key}`);
    }
    return target;
  }
}
