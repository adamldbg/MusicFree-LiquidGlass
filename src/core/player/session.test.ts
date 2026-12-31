/**
 * PlayerSession 的持久化读取单测：重点覆盖「随机播放与循环模式分离」后的会话兼容
 * 旧会话把随机存成 repeatMode = 'SHUFFLE'，读取时必须迁移为 Queue + 随机开启，且不抛错
 */
interface StoredMap {
    [key: string]: unknown;
}
const storeData: StoredMap = {};

jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: () => ({}),
    getObject: (_store: unknown, key: string) => storeData[key],
    setObject: (_store: unknown, key: string, value: unknown) => {
        if (value === undefined) {
            delete storeData[key];
        } else {
            storeData[key] = value;
        }
        return true;
    },
}));

jest.mock('@/utils/media', () => ({
    coerceMusicItem: (value: unknown) =>
        value && typeof value === 'object' ? value : null,
    isSameMediaRef: (
        a: { platform: string; id: string },
        b: { platform: string; id: string },
    ) => a.platform === b.platform && a.id === b.id,
}));

import { PLAYER_PERSIST_KEYS, PlayerSession } from './session';
import { RepeatMode } from './types';

function resetStore(): void {
    for (const key of Object.keys(storeData)) {
        delete storeData[key];
    }
}

beforeEach(() => {
    resetStore();
});

describe('PlayerSession · 循环模式与随机开关', () => {
    it('空会话回落为列表循环且随机关闭', () => {
        const restored = new PlayerSession().read();

        expect(restored.repeatMode).toBe(RepeatMode.Queue);
        expect(restored.shuffleEnabled).toBe(false);
    });

    it('新会话分别读回 repeatMode 与 shuffle', () => {
        storeData[PLAYER_PERSIST_KEYS.repeatMode] = RepeatMode.Single;
        storeData[PLAYER_PERSIST_KEYS.shuffle] = true;

        const restored = new PlayerSession().read();

        expect(restored.repeatMode).toBe(RepeatMode.Single);
        expect(restored.shuffleEnabled).toBe(true);
    });

    it('旧会话的 SHUFFLE 迁移为列表循环 + 随机开启，不抛错', () => {
        storeData[PLAYER_PERSIST_KEYS.repeatMode] = 'SHUFFLE';

        const session = new PlayerSession();
        const restored = session.read();
        expect(restored.repeatMode).toBe(RepeatMode.Queue);
        expect(restored.shuffleEnabled).toBe(true);

        // 迁移后重新写入的是新语义，不再写 SHUFFLE
        session.saveRepeatMode(restored.repeatMode);
        session.saveShuffle(restored.shuffleEnabled);
        expect(storeData[PLAYER_PERSIST_KEYS.repeatMode]).toBe(
            RepeatMode.Queue,
        );
        expect(storeData[PLAYER_PERSIST_KEYS.shuffle]).toBe(true);
    });

    it('旧会话的 SHUFFLE 在新键缺失时迁移为随机开启', () => {
        storeData[PLAYER_PERSIST_KEYS.repeatMode] = 'SHUFFLE';

        const restored = new PlayerSession().read();

        expect(restored.repeatMode).toBe(RepeatMode.Queue);
        expect(restored.shuffleEnabled).toBe(true);
    });

    it('旧键 SHUFFLE 残留时，新键已写 false 则随机关闭', () => {
        storeData[PLAYER_PERSIST_KEYS.repeatMode] = 'SHUFFLE';
        storeData[PLAYER_PERSIST_KEYS.shuffle] = false;

        const restored = new PlayerSession().read();

        expect(restored.repeatMode).toBe(RepeatMode.Queue);
        expect(restored.shuffleEnabled).toBe(false);
    });

    it('无法识别的 repeatMode 与 shuffle 值回落为默认，不抛错', () => {
        storeData[PLAYER_PERSIST_KEYS.repeatMode] = 'BOGUS';
        storeData[PLAYER_PERSIST_KEYS.shuffle] = 'yes';

        const restored = new PlayerSession().read();

        expect(restored.repeatMode).toBe(RepeatMode.Queue);
        expect(restored.shuffleEnabled).toBe(false);
    });

    it('saveShuffle 写入独立键，saveRepeatMode 不触碰 shuffle 键', () => {
        const session = new PlayerSession();
        session.saveShuffle(true);
        session.saveRepeatMode(RepeatMode.Single);

        expect(storeData[PLAYER_PERSIST_KEYS.shuffle]).toBe(true);
        expect(storeData[PLAYER_PERSIST_KEYS.repeatMode]).toBe(
            RepeatMode.Single,
        );
        const restored = session.read();
        expect(restored.shuffleEnabled).toBe(true);
        expect(restored.repeatMode).toBe(RepeatMode.Single);
    });
});
