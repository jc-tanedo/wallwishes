export interface SecretStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys?(): Promise<readonly string[]>;
}

const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function encodeUtf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;

    out += BASE64URL_ALPHABET[(triple >> 18) & 0x3f];
    out += BASE64URL_ALPHABET[(triple >> 12) & 0x3f];
    if (hasB1) out += BASE64URL_ALPHABET[(triple >> 6) & 0x3f];
    if (hasB2) out += BASE64URL_ALPHABET[triple & 0x3f];
  }
  return out;
}

/**
 * expo-secure-store restricts keys to [A-Za-z0-9._-]+.
 * Encoding the raw key into base64url keeps mappings bijective and collision-free.
 */
export function sanitizeSecureStoreKey(rawKey: string): string {
  return `ww.${encodeUtf8ToBase64Url(rawKey)}`;
}

export function createMemorySecretStore(): SecretStore & { snapshot(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async deleteItem(key) {
      map.delete(key);
    },
    snapshot() {
      return Object.fromEntries(map.entries());
    },
  };
}

export function createMemoryKeyValueStore(): KeyValueStore & { snapshot(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
    async getAllKeys() {
      return [...map.keys()];
    },
    snapshot() {
      return Object.fromEntries(map.entries());
    },
  };
}

export function createExpoSecretStore(): SecretStore {
  return {
    async getItem(key) {
      const SecureStore = await import('expo-secure-store');
      return SecureStore.getItemAsync(sanitizeSecureStoreKey(key));
    },
    async setItem(key, value) {
      const SecureStore = await import('expo-secure-store');
      await SecureStore.setItemAsync(sanitizeSecureStoreKey(key), value);
    },
    async deleteItem(key) {
      const SecureStore = await import('expo-secure-store');
      await SecureStore.deleteItemAsync(sanitizeSecureStoreKey(key));
    },
  };
}

export function createExpoKeyValueStore(): KeyValueStore {
  return {
    async getItem(key) {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      return AsyncStorage.getItem(key);
    },
    async setItem(key, value) {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      await AsyncStorage.setItem(key, value);
    },
    async removeItem(key) {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      await AsyncStorage.removeItem(key);
    },
    async getAllKeys() {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      return AsyncStorage.getAllKeys();
    },
  };
}
