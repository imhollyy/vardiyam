/* eslint-disable @typescript-eslint/no-require-imports -- native modules must load lazily; they do not exist in Expo Go */
import { PRO_PRODUCT_ID, type StoreOwnershipResult } from './premium.ts';

export type PurchaseEvent = { productId: string; finish: () => Promise<void> };
export type PurchaseFailure = { cancelled: boolean; message: string };

export type StoreAdapter = {
  connect: () => Promise<void>;
  fetchPriceLabel: () => Promise<string | null>;
  queryOwnership: () => Promise<StoreOwnershipResult>;
  buy: () => Promise<void>;
  subscribe: (onPurchase: (event: PurchaseEvent) => void, onFailure: (failure: PurchaseFailure) => void) => () => void;
};

// Loaded lazily and only outside Expo Go; expo-iap has no JS fallback there.
export function createNativeStoreAdapter(): StoreAdapter {
  const iap = () => require('expo-iap') as typeof import('expo-iap');
  return {
    async connect() {
      await iap().initConnection();
    },

    async fetchPriceLabel() {
      const products = await iap().fetchProducts({ skus: [PRO_PRODUCT_ID], type: 'in-app' });
      const product = products?.find((p) => p.id === PRO_PRODUCT_ID);
      return product?.displayPrice ?? null;
    },

    async queryOwnership() {
      try {
        const purchases = await iap().getAvailablePurchases();
        return { ok: true, productIds: purchases.map((p) => p.productId) };
      } catch {
        return { ok: false };
      }
    },

    async buy() {
      await iap().requestPurchase({
        request: { apple: { sku: PRO_PRODUCT_ID }, google: { skus: [PRO_PRODUCT_ID] } },
        type: 'in-app',
      });
    },

    subscribe(onPurchase, onFailure) {
      const lib = iap();
      const updated = lib.purchaseUpdatedListener((purchase) => {
        onPurchase({
          productId: purchase.productId,
          finish: () => lib.finishTransaction({ purchase, isConsumable: false }).then(() => undefined),
        });
      });
      const failed = lib.purchaseErrorListener((error) => {
        onFailure({ cancelled: String(error.code) === 'user-cancelled', message: error.message });
      });
      return () => { updated.remove(); failed.remove(); };
    },
  };
}
