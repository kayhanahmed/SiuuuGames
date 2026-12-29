const PLAYER_TOKEN_KEY = 'siuuugames_player_token';
const NICKNAME_KEY = 'siuuugames_nickname';
const TAB_SLOT_KEY = 'siuuugames_tab_slot';

function getTabSlot(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const fromUrl = new URLSearchParams(window.location.search).get('p')?.trim();
    if (fromUrl) {
      sessionStorage.setItem(TAB_SLOT_KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(TAB_SLOT_KEY);
  } catch {
    return null;
  }
}

function getStorageAndKeys(): { storage: Storage; tokenKey: string; nicknameKey: string } {
  const slot = getTabSlot();
  if (slot) {
    return {
      storage: sessionStorage,
      tokenKey: `${PLAYER_TOKEN_KEY}_${slot}`,
      nicknameKey: `${NICKNAME_KEY}_${slot}`,
    };
  }
  return {
    storage: localStorage,
    tokenKey: PLAYER_TOKEN_KEY,
    nicknameKey: NICKNAME_KEY,
  };
}

function generateFallbackToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getOrCreatePlayerToken(): string {
  try {
    const { storage, tokenKey } = getStorageAndKeys();
    const existing = storage.getItem(tokenKey);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : generateFallbackToken();
    storage.setItem(tokenKey, token);
    return token;
  } catch {
    return generateFallbackToken();
  }
}

export function getSavedNickname(): string {
  try {
    const { storage, nicknameKey } = getStorageAndKeys();
    return storage.getItem(nicknameKey) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(nickname: string): void {
  try {
    const { storage, nicknameKey } = getStorageAndKeys();
    storage.setItem(nicknameKey, nickname.trim());
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
}
