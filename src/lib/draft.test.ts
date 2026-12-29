import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, readDraft, writeDraft } from './draft';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('drafts', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trip, with a timestamp', () => {
    writeDraft('trade.new', { note: '等回踩再进' });
    const d = readDraft<{ note: string }>('trade.new');
    expect(d?.data).toEqual({ note: '等回踩再进' });
    expect(Number.isNaN(Date.parse(d!.savedAt))).toBe(false);
  });

  it('are kept apart per trade and can be cleared', () => {
    writeDraft('trade.new', 1);
    writeDraft('trade.abc', 2);
    clearDraft('trade.new');
    expect(readDraft('trade.new')).toBeNull();
    expect(readDraft<number>('trade.abc')?.data).toBe(2);
  });

  it('treat corrupt storage as no draft', () => {
    localStorage.setItem('journal.draft.trade.new', '{oops');
    expect(readDraft('trade.new')).toBeNull();
  });

  it('never throw when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => writeDraft('k', 1)).not.toThrow();
    expect(readDraft('k')).toBeNull();
    expect(() => clearDraft('k')).not.toThrow();
  });
});
