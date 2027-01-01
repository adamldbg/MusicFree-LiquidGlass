import CryptoJS from 'crypto-js';

const BASE64URL_ALPHABET =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function randomBytes(length: number): Uint8Array {
    const cryptoObj = (
        globalThis as {
            crypto?: {
                getRandomValues?: (array: Uint8Array) => Uint8Array;
            };
        }
    ).crypto;
    if (!cryptoObj?.getRandomValues) {
        throw new Error(
            'Générateur aléatoire cryptographique indisponible sur cet appareil',
        );
    }
    const bytes = new Uint8Array(length);
    cryptoObj.getRandomValues(bytes);
    return bytes;
}

/** Encodage base64url sans padding (RFC 4648 §5). */
export function base64UrlEncode(bytes: Uint8Array): string {
    let output = '';
    let buffer = 0;
    let bits = 0;
    for (let index = 0; index < bytes.length; index += 1) {
        buffer = (buffer << 8) | (bytes[index] as number);
        bits += 8;
        while (bits > 6) {
            bits -= 6;
            output += BASE64URL_ALPHABET[(buffer >> bits) & 0x3f];
        }
    }
    if (bits > 0) {
        output += BASE64URL_ALPHABET[(buffer << (6 - bits)) & 0x3f];
    }
    return output;
}

/** Code verifier PKCE : 64 caractères base64url aléatoires (43 à 128 requis). */
export function createCodeVerifier(byteLength = 48): string {
    return base64UrlEncode(randomBytes(byteLength));
}

/** Défi S256 : base64url(SHA-256(verifier)). */
export function createCodeChallenge(verifier: string): string {
    const digest = CryptoJS.SHA256(verifier).toString(CryptoJS.enc.Base64);
    return digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/[=]+$/, '');
}

/** Paramètre `state` imprévisible pour protéger le retour OAuth. */
export function createOAuthState(byteLength = 24): string {
    return base64UrlEncode(randomBytes(byteLength));
}

export function createPkcePair(): {
    verifier: string;
    challenge: string;
    state: string;
} {
    const verifier = createCodeVerifier();
    return {
        verifier,
        challenge: createCodeChallenge(verifier),
        state: createOAuthState(),
    };
}
