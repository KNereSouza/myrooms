import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app } from 'electron';

/**
 * Armazenamento chave/valor do plugin de auth, num JSON na pasta de dados do app. Os valores já
 * chegam **cifrados** com o `safeStorage` do sistema (Keychain no macOS); este arquivo só guarda
 * texto opaco. Evita a dependência `conf` e mantém o bundle do main sem `node_modules`.
 */
export function fileStorage() {
  const file = join(app.getPath('userData'), 'auth.json');
  let cache: Record<string, unknown> | null = null;

  const load = (): Record<string, unknown> => {
    if (cache) {
      return cache;
    }
    try {
      cache = existsSync(file)
        ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)
        : {};
    } catch {
      cache = {};
    }
    return cache;
  };

  return {
    getItem: (key: string): unknown => load()[key] ?? null,
    setItem: (key: string, value: unknown): void => {
      const data = { ...load(), [key]: value };
      cache = data;
      mkdirSync(dirname(file), { recursive: true });
      // Grava em arquivo temporário e renomeia: nunca deixa o JSON pela metade.
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
      renameSync(tmp, file);
    },
  };
}
