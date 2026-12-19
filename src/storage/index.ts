import { DexieDataStore } from './dexie/DexieDataStore';
import type { DataStore } from './types';

export type * from './types';

/**
 * Único lugar que escolhe a implementação do armazenamento.
 * Para migrar para o Supabase, crie `SupabaseDataStore implements DataStore`
 * e troque apenas esta função.
 */
export function createDataStore(): DataStore {
  return new DexieDataStore();
}
