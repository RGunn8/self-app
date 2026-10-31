// Where Convex Auth keeps the session: the keychain / keystore, never plain storage.
// Its keys are letters, digits and underscores, which SecureStore accepts as they are.
import type { TokenStorage } from '@convex-dev/auth/react';
import * as SecureStore from 'expo-secure-store';

export const secureTokenStorage: TokenStorage = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};
