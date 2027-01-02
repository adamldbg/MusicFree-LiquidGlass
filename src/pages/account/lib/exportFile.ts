/** Écrit l'export JSON dans un fichier temporaire puis ouvre le partage système. */
import { unlink, writeFile } from '@dr.pogodin/react-native-fs';
import { shareAsync } from 'expo-sharing';

import { basePath } from '@/infra/paths';
import { localPathToUri } from '@/utils/media';

export async function shareExportJson(json: string): Promise<void> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filePath = `${basePath}/adtify-export-${stamp}.json`;
    await writeFile(filePath, json, 'utf8');
    try {
        await shareAsync(localPathToUri(filePath), {
            mimeType: 'application/json',
            dialogTitle: 'Adtify — export de données',
        });
    } finally {
        await unlink(filePath).catch(() => undefined);
    }
}
