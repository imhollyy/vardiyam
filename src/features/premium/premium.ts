export const PRO_PRODUCT_ID = 'com.imhollyy.mesaipusulasi.pro';

export function isAnalysisUnlocked(state: { isPro: boolean; sessionUnlocked: boolean }): boolean {
  return state.isPro || state.sessionUnlocked;
}

export type StoreOwnershipResult = { ok: true; productIds: readonly string[] } | { ok: false };

export type ProFlagStorage = {
  get: () => Promise<boolean>;
  set: () => Promise<void>;
  clear: () => Promise<void>;
};

// StoreKit is the source of truth; the local flag is only an offline cache.
export async function reconcileProFlag(result: StoreOwnershipResult, storage: ProFlagStorage): Promise<boolean> {
  if (!result.ok) return storage.get();
  if (result.productIds.includes(PRO_PRODUCT_ID)) {
    await storage.set();
    return true;
  }
  await storage.clear();
  return false;
}
