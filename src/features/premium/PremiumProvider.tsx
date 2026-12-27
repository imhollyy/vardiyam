import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

import { useAppDatabase } from '@/src/data/AppDatabaseProvider';
import { clearProUnlocked, getProUnlocked, saveProUnlocked } from '@/src/data/appPreferencesRepository';
import { PRO_PRODUCT_ID, isAnalysisUnlocked, reconcileProFlag, type ProFlagStorage } from './premium.ts';
import { runRewardedFlow, type RewardedAdapter } from './rewardedAd.ts';
import type { StoreAdapter } from './storeAdapter.ts';

export type PremiumContextValue = {
  isPro: boolean;
  sessionUnlocked: boolean;
  isAnalysisUnlocked: boolean;
  unlockForSession: () => void;
  watchRewardedAd: () => Promise<void>;
  adLoading: boolean;
  purchasePro: () => Promise<void>;
  restorePurchases: () => Promise<void>;
  proPriceLabel: string | null;
  loading: boolean;
};

const PremiumContext = createContext<PremiumContextValue | null>(null);

export function usePremium(): PremiumContextValue {
  const value = useContext(PremiumContext);
  if (!value) throw new Error('usePremium must be used inside PremiumProvider.');
  return value;
}

const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function PremiumProvider({ children }: PropsWithChildren) {
  return IS_EXPO_GO && __DEV__
    ? <ExpoGoPremiumProvider>{children}</ExpoGoPremiumProvider>
    : <NativePremiumProvider>{children}</NativePremiumProvider>;
}

function ExpoGoPremiumProvider({ children }: PropsWithChildren) {
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [adLoading, setAdLoading] = useState(false);

  const watchRewardedAd = useCallback(async () => {
    setAdLoading(true);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setSessionUnlocked(true);
    setAdLoading(false);
  }, []);

  const notSupported = useCallback(async () => {
    Alert.alert('Expo Go', "Expo Go'da satın alma test edilemez.");
  }, []);

  const value = useMemo<PremiumContextValue>(() => ({
    isPro: false,
    sessionUnlocked,
    isAnalysisUnlocked: isAnalysisUnlocked({ isPro: false, sessionUnlocked }),
    unlockForSession: () => setSessionUnlocked(true),
    watchRewardedAd,
    adLoading,
    purchasePro: notSupported,
    restorePurchases: notSupported,
    proPriceLabel: null,
    loading: false,
  }), [sessionUnlocked, adLoading, watchRewardedAd, notSupported]);

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
}

function NativePremiumProvider({ children }: PropsWithChildren) {
  const database = useAppDatabase();
  const [isPro, setIsPro] = useState(false);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [proPriceLabel, setProPriceLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const storeRef = useRef<StoreAdapter | null>(null);
  const adAdapterRef = useRef<RewardedAdapter | null>(null);

  const storage = useMemo<ProFlagStorage>(() => ({
    get: () => getProUnlocked(database),
    set: () => saveProUnlocked(database),
    clear: () => clearProUnlocked(database),
  }), [database]);

  const reconcile = useCallback(async (): Promise<boolean | null> => {
    const store = storeRef.current;
    if (!store) return null;
    const ownership = await store.queryOwnership();
    const result = await reconcileProFlag(ownership, storage);
    setIsPro(result);
    return ownership.ok ? result : null;
  }, [storage]);

  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void (async () => {
      try { if (await getProUnlocked(database) && !disposed) setIsPro(true); } catch { /* cache only */ }
      try {
        const { createNativeStoreAdapter } = await import('./storeAdapter.ts');
        const store = createNativeStoreAdapter();
        storeRef.current = store;
        unsubscribe = store.subscribe(
          (event) => {
            if (event.productId !== PRO_PRODUCT_ID) return;
            void (async () => {
              // Grant first; if finish fails StoreKit redelivers the transaction on next launch.
              await saveProUnlocked(database).catch(() => undefined);
              if (!disposed) setIsPro(true);
              await event.finish().catch(() => undefined);
            })();
          },
          (failure) => {
            if (!failure.cancelled) Alert.alert('Satın alma', 'Satın alma tamamlanamadı. Lütfen tekrar dene.');
          },
        );
        await store.connect();
        await reconcile();
        const label = await store.fetchPriceLabel();
        if (!disposed) setProPriceLabel(label);
      } catch {
        // Offline or store unavailable: keep the cached flag, never touch it.
      } finally {
        if (!disposed) setLoading(false);
      }
    })();
    return () => { disposed = true; unsubscribe?.(); };
  }, [database, reconcile]);

  const purchasePro = useCallback(async () => {
    const store = storeRef.current;
    if (!store) {
      Alert.alert('Satın alma', 'Mağazaya şu an ulaşılamıyor.');
      return;
    }
    try { await store.buy(); } catch {
      Alert.alert('Satın alma', 'Satın alma başlatılamadı. Lütfen tekrar dene.');
    }
  }, []);

  const restorePurchases = useCallback(async () => {
    const result = await reconcile();
    if (result === null) Alert.alert('Geri yükleme', 'Geri yükleme şu an yapılamadı. Bağlantını kontrol edip tekrar dene.');
    else if (result) Alert.alert('Geri yükleme', 'Satın alımın geri yüklendi');
    else Alert.alert('Geri yükleme', Platform.OS === 'android' ? 'Bu Google hesabında Pro satın alımı bulunamadı' : 'Bu Apple hesabında Pro satın alımı bulunamadı');
  }, [reconcile]);

  const watchRewardedAd = useCallback(async () => {
    if (isPro || adLoading) return;
    setAdLoading(true);
    try {
      if (!adAdapterRef.current) {
        const { createNativeRewardedAdapter } = await import('./nativeAds.ts');
        adAdapterRef.current = createNativeRewardedAdapter();
      }
      const outcome = await runRewardedFlow(adAdapterRef.current);
      if (outcome.status === 'earned') setSessionUnlocked(true);
      else if (outcome.status === 'fallback') {
        Alert.alert('Reklam', outcome.message);
        setSessionUnlocked(true);
      }
    } finally {
      setAdLoading(false);
    }
  }, [isPro, adLoading]);

  const value = useMemo<PremiumContextValue>(() => ({
    isPro,
    sessionUnlocked,
    isAnalysisUnlocked: isAnalysisUnlocked({ isPro, sessionUnlocked }),
    unlockForSession: () => setSessionUnlocked(true),
    watchRewardedAd,
    adLoading,
    purchasePro,
    restorePurchases,
    proPriceLabel,
    loading,
  }), [isPro, sessionUnlocked, adLoading, watchRewardedAd, purchasePro, restorePurchases, proPriceLabel, loading]);

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
}
