/**
 * Adaptateur fetch minimal basé sur XMLHttpRequest natif React Native.
 * Le fetch global fourni par Expo (runtime winter) exige ReadableStream, absent
 * sur Hermes dans cette app ; XHR fonctionne sur Android sans dépendance.
 * Exposé avec la même forme que fetch pour être injecté dans core/search et
 * core/accounts.
 */
type HeaderInput =
    | Record<string, string>
    | readonly (readonly [string, string])[]
    | { forEach(callback: (value: string, key: string) => void): void };

function applyHeaders(
    xhr: XMLHttpRequest,
    headers: HeaderInput | undefined,
): void {
    if (!headers) {
        return;
    }
    if (Array.isArray(headers)) {
        for (const [key, value] of headers) {
            xhr.setRequestHeader(key, value);
        }
        return;
    }
    const maybeHeaders = headers as {
        forEach?: (callback: (value: string, key: string) => void) => void;
    };
    if (typeof maybeHeaders.forEach === 'function') {
        maybeHeaders.forEach((value, key) => xhr.setRequestHeader(key, value));
        return;
    }
    for (const [key, value] of Object.entries(
        headers as Record<string, string>,
    )) {
        if (typeof value === 'string') {
            xhr.setRequestHeader(key, value);
        }
    }
}

export function xhrFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
): Promise<Response> {
    return new Promise<Response>((resolve, reject) => {
        const url =
            typeof input === 'string'
                ? input
                : input instanceof URL
                ? input.toString()
                : input.url;
        const method =
            init?.method ??
            (typeof input === 'object' && 'method' in input
                ? input.method
                : 'GET');
        const xhr = new XMLHttpRequest();
        xhr.open(method, url, true);
        xhr.timeout = 30000;
        try {
            applyHeaders(xhr, init?.headers as HeaderInput | undefined);
        } catch {
            // en-tête refusé : la requête continuera sans lui et échouera explicitement
        }
        const signal = init?.signal;
        const onAbort = () => xhr.abort();
        if (signal) {
            if (signal.aborted) {
                const error = new Error('Request aborted');
                error.name = 'AbortError';
                reject(error);
                return;
            }
            signal.addEventListener('abort', onAbort);
        }
        const cleanup = () => {
            signal?.removeEventListener('abort', onAbort);
        };
        xhr.onload = () => {
            cleanup();
            const text = xhr.responseText ?? '';
            resolve({
                ok: xhr.status >= 200 && xhr.status < 300,
                status: xhr.status,
                statusText: xhr.statusText,
                url: xhr.responseURL || url,
                headers: {
                    get: (name: string) => xhr.getResponseHeader(name) ?? null,
                    has: (name: string) => xhr.getResponseHeader(name) != null,
                },
                text: async () => text,
                json: async () => JSON.parse(text) as unknown,
            } as unknown as Response);
        };
        xhr.onerror = () => {
            cleanup();
            reject(new TypeError('Network request failed'));
        };
        xhr.ontimeout = () => {
            cleanup();
            reject(new TypeError('Network request timed out'));
        };
        xhr.onabort = () => {
            cleanup();
            const error = new Error('Request aborted');
            error.name = 'AbortError';
            reject(error);
        };
        const body =
            init?.body == null || typeof init.body === 'string'
                ? (init?.body as string | null | undefined) ?? null
                : String(init.body);
        xhr.send(body);
    });
}
