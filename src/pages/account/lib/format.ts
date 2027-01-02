/** Petites fonctions d'affichage du compte (pures, testables). */

/** Octets → « 512 o », « 1,4 Ko », « 12 Mo » (unités françaises) */
export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return '0 o';
    }
    const units = ['o', 'Ko', 'Mo', 'Go'];
    let value = bytes;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
        value /= 1024;
        index += 1;
    }
    if (index === 0) {
        return `${Math.round(value)} o`;
    }
    const rounded = value < 10 ? value.toFixed(1).replace('.', ',') : String(Math.round(value));
    return `${rounded} ${units[index]}`;
}

/** Date ISO → « JJ/MM/AAAA » ; chaîne vide si absente ou illisible */
export function formatIsoDate(iso: string | undefined): string {
    if (!iso) {
        return '';
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!match) {
        return '';
    }
    return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Type MIME déduit de l'extension d'un nom de fichier image */
export function mimeFromFileName(name: string): string | undefined {
    const lower = name.toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
        return 'image/jpeg';
    }
    if (lower.endsWith('.png')) {
        return 'image/png';
    }
    if (lower.endsWith('.webp')) {
        return 'image/webp';
    }
    return undefined;
}
