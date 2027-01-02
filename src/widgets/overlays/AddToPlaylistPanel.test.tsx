/**
 * Feuille « Ajouter à une playlist » : création, ajout, doublon, erreur.
 * Composants remplacés par des hôtes chaînes ; on vérifie les appels réels
 * au core et les retours affichés à l'utilisateur.
 */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { showToast } from '@/components/overlay';
import { playlist } from '@/core/playlist';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { showAddToPlaylistPanel } from './AddToPlaylistPanel';

import type { MusicItem } from '@/types';

jest.mock('@/components/motion/Reveal', () => {
    const { createElement } = jest.requireActual('react');
    return {
        Reveal: (props: Record<string, unknown>) =>
            createElement('Reveal', null, props.children),
    };
});
jest.mock('@/components/overlay', () => ({
    definePanel: (view: unknown) => view,
    showToast: jest.fn(),
}));
jest.mock('@/components/ui/Icon', () => ({ Icon: 'Icon' }));
jest.mock('@/components/ui/ListItem', () => {
    const { createElement } = jest.requireActual('react');
    return {
        ListItem: (props: Record<string, unknown>) =>
            createElement(
                'ListItem',
                {
                    onPress: props.onPress,
                    accessibilityLabel: props.accessibilityLabel,
                },
                props.leading,
                props.title,
            ),
    };
});
jest.mock('@/components/ui/Text', () => ({ Text: 'Text' }));
jest.mock('@/core/playlist', () => ({
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH: 120,
    playlist: {
        addMusicToLocalPlaylist: jest.fn(),
        createLocalPlaylist: jest.fn(),
    },
    useLocalPlaylists: () => [
        { id: 'p1', kind: 'user', title: 'Rap FR', musicCount: 2 },
        { id: 'p2', kind: 'user', title: 'Chill', musicCount: 0 },
    ],
}));
jest.mock('@/design', () => ({
    layout: { mediaThumbnail: 48 },
    radius: { md: 8 },
    space: { lg: 16, md: 12 },
    useColors: () => ({ surfaceVariant: '#222' }),
}));
jest.mock('@/i18n', () => ({
    useT: () => (key: string, params?: Record<string, unknown>) =>
        `${key}${params ? JSON.stringify(params) : ''}`,
}));
jest.mock('@/widgets/LocalPlaylistRow', () => ({
    LocalPlaylistRow: 'LocalPlaylistRow',
}));
jest.mock('@/widgets/overlays/TextPromptPanel', () => ({
    showTextPromptPanel: jest.fn(),
}));

const mockToast = showToast as jest.Mock;
const mockAdd = playlist.addMusicToLocalPlaylist as jest.Mock;
const mockCreate = playlist.createLocalPlaylist as jest.Mock;
const mockPrompt = showTextPromptPanel as jest.Mock;

const Panel = showAddToPlaylistPanel as unknown as React.ComponentType<{
    payload: { items: MusicItem[] };
    close: (value?: unknown) => void;
}>;

const items: MusicItem[] = [
    {
        platform: 'apple',
        id: 't1',
        title: 'Morceau',
        artist: 'Artiste',
        album: 'Album',
        artwork: '',
        duration: 180,
    },
];

/** Même règle que le mock i18n : évite que « added » matche « addedPartial » */
function tr(key: string, params?: Record<string, unknown>): string {
    return `${key}${params ? JSON.stringify(params) : ''}`;
}

async function renderPanel(close = jest.fn()) {
    let renderer!: ReactTestRenderer;
    await act(async () => {
        renderer = create(<Panel payload={{ items }} close={close} />);
    });
    return { renderer, close };
}

function playlistRow(renderer: ReactTestRenderer, id: string) {
    return renderer.root
        .findAllByType('LocalPlaylistRow' as never)
        .find(node => (node.props.item as { id: string }).id === id)!;
}

beforeEach(() => {
    jest.clearAllMocks();
});

it('ajoute les morceaux à la playlist choisie et ferme la feuille', async () => {
    mockAdd.mockResolvedValue({ added: 1, duplicates: 0, invalid: 0 });
    const { renderer, close } = await renderPanel();
    await act(async () => {
        playlistRow(renderer, 'p1').props.onPress();
    });
    expect(mockAdd).toHaveBeenCalledWith('p1', items);
    expect(mockToast).toHaveBeenCalledWith(
        tr('addToPlaylistPanel.added', { count: 1 }),
        { type: 'success' },
    );
    expect(close).toHaveBeenCalled();
    await act(async () => renderer.unmount());
});

it('signale un morceau déjà présent sans le compter comme ajouté', async () => {
    mockAdd.mockResolvedValue({ added: 0, duplicates: 1, invalid: 0 });
    const { renderer, close } = await renderPanel();
    await act(async () => {
        playlistRow(renderer, 'p1').props.onPress();
    });
    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(tr('addToPlaylistPanel.allExist'), {
        type: 'info',
    });
    expect(close).toHaveBeenCalled();
    await act(async () => renderer.unmount());
});

it('signale les doublons quand une partie seulement est ajoutée', async () => {
    mockAdd.mockResolvedValue({ added: 1, duplicates: 2, invalid: 0 });
    const { renderer } = await renderPanel();
    await act(async () => {
        playlistRow(renderer, 'p2').props.onPress();
    });
    expect(mockToast).toHaveBeenCalledWith(
        tr('addToPlaylistPanel.addedWithDuplicates', {
            count: 1,
            duplicates: 2,
        }),
        { type: 'success' },
    );
    await act(async () => renderer.unmount());
});

it('garde la feuille ouverte et montre une erreur claire si l’écriture échoue', async () => {
    mockAdd.mockRejectedValueOnce(new Error('disk full'));
    const { renderer, close } = await renderPanel();
    await act(async () => {
        playlistRow(renderer, 'p1').props.onPress();
    });
    expect(mockToast).toHaveBeenCalledWith(tr('feedback.operationFailed'), {
        type: 'error',
    });
    expect(close).not.toHaveBeenCalled();
    // Anti-double-clic relâché : un second essai réussi doit fonctionner
    mockAdd.mockResolvedValueOnce({ added: 1, duplicates: 0, invalid: 0 });
    await act(async () => {
        playlistRow(renderer, 'p1').props.onPress();
    });
    expect(close).toHaveBeenCalled();
    await act(async () => renderer.unmount());
});

it('crée une nouvelle playlist nommée puis y ajoute les morceaux', async () => {
    mockCreate.mockResolvedValue('new-id');
    mockAdd.mockResolvedValue({ added: 1, duplicates: 0, invalid: 0 });
    mockPrompt.mockImplementation(
        async (options: {
            onSubmit: (
                value: string,
            ) => Promise<{ ok: boolean; result?: string }>;
        }) => {
            const outcome = await options.onSubmit('  Ma playlist  ');
            return outcome.ok ? outcome.result : undefined;
        },
    );
    const { renderer, close } = await renderPanel();
    const createRow = renderer.root
        .findAllByType('ListItem' as never)
        .find(
            node =>
                node.props.accessibilityLabel ===
                tr('addToPlaylistPanel.createNew'),
        )!;
    await act(async () => {
        createRow.props.onPress();
    });
    expect(mockCreate).toHaveBeenCalledWith({ title: 'Ma playlist' });
    expect(mockAdd).toHaveBeenCalledWith('new-id', items);
    expect(close).toHaveBeenCalled();
    await act(async () => renderer.unmount());
});
