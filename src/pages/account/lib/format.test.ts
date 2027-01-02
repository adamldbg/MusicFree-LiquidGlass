import { formatBytes, formatIsoDate, mimeFromFileName } from './format';

describe('account/format', () => {
    it('formate les octets en unités françaises', () => {
        expect(formatBytes(0)).toBe('0 o');
        expect(formatBytes(-5)).toBe('0 o');
        expect(formatBytes(NaN)).toBe('0 o');
        expect(formatBytes(512)).toBe('512 o');
        expect(formatBytes(1024)).toBe('1,0 Ko');
        expect(formatBytes(1536)).toBe('1,5 Ko');
        expect(formatBytes(12 * 1024)).toBe('12 Ko');
        expect(formatBytes(5 * 1024 * 1024)).toBe('5,0 Mo');
    });

    it('formate les dates ISO en JJ/MM/AAAA', () => {
        expect(formatIsoDate('2026-03-09T12:00:00Z')).toBe('09/03/2026');
        expect(formatIsoDate(undefined)).toBe('');
        expect(formatIsoDate('demain')).toBe('');
    });

    it('déduit le type MIME d’un nom de fichier', () => {
        expect(mimeFromFileName('Photo.JPG')).toBe('image/jpeg');
        expect(mimeFromFileName('photo.jpeg')).toBe('image/jpeg');
        expect(mimeFromFileName('photo.png')).toBe('image/png');
        expect(mimeFromFileName('photo.webp')).toBe('image/webp');
        expect(mimeFromFileName('photo.gif')).toBeUndefined();
        expect(mimeFromFileName('photo')).toBeUndefined();
    });
});
