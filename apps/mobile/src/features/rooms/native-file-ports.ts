import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import type { FilePorts } from './attachment-files';

/**
 * Os `FilePorts` de verdade: seletor de Arquivos do sistema (que copia para o cache do app),
 * `expo-file-system` e a folha de compartilhar. Tudo que cai no cache é apagado por quem pediu.
 */
export const nativeFilePorts: FilePorts = {
  async pick() {
    const result = await getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) {
      return null;
    }
    return {
      name: asset.name,
      mime: asset.mimeType ?? '',
      // Sem tamanho do sistema, mede a cópia do cache (sem ler o conteúdo).
      size: asset.size ?? new File(asset.uri).size,
      uri: asset.uri,
    };
  },
  read: (uri) => new File(uri).bytes(),
  async write(name, bytes) {
    // Um nome único por entrega: dois downloads de `foto.png` não se atropelam.
    const file = new File(Paths.cache, `${Date.now()}-${name}`);
    file.create();
    await file.write(bytes);
    return file.uri;
  },
  share: (uri, mime) => shareAsync(uri, { mimeType: mime }),
  remove(uri) {
    try {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
  },
};
