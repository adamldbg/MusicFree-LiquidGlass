/** Choix et lecture d'une photo de profil (fichier image local → base64). */
import { readFile, stat } from '@dr.pogodin/react-native-fs';

import { AVATAR_MAX_BYTES } from '@/core/cloud';
import { pickFile } from '@/infra/documentPicker';

import { mimeFromFileName } from './format';

export type PickedAvatar =
    | { kind: 'canceled' }
    | { kind: 'ok'; base64: string; mime: string }
    | { kind: 'error'; errorKey: string };

/** Ouvre le sélecteur d'images puis lit le fichier (taille et type vérifiés) */
export async function pickAvatar(): Promise<PickedAvatar> {
    const picked = await pickFile({
        types: ['image/jpeg', 'image/png', 'image/webp'],
    });
    if (!picked) {
        return { kind: 'canceled' };
    }
    const mime = mimeFromFileName(picked.name) ?? mimeFromFileName(picked.uri);
    if (!mime) {
        return { kind: 'error', errorKey: 'cloud.errors.avatarType' };
    }
    const info = await stat(picked.uri);
    if (info.size <= 0) {
        return { kind: 'error', errorKey: 'cloud.errors.avatarEmpty' };
    }
    if (info.size > AVATAR_MAX_BYTES) {
        return { kind: 'error', errorKey: 'cloud.errors.avatarTooLarge' };
    }
    const base64 = await readFile(picked.uri, 'base64');
    return { kind: 'ok', base64, mime };
}
