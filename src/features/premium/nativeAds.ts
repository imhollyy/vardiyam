/* eslint-disable @typescript-eslint/no-require-imports -- native modules must load lazily; they do not exist in Expo Go */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { RewardedAdapter, RewardedHandle } from './rewardedAd.ts';

const LOAD_TIMEOUT_MS = 15_000;

function resolveAdUnitId(testRewardedId: string): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { admobIosRewardedId?: string | null; admobAndroidRewardedId?: string | null; buildProfile?: string | null };
  // Never serve real ads in dev/preview: tapping your own real ads can get the AdMob account suspended.
  if (__DEV__ || extra.buildProfile !== 'production') return testRewardedId;
  const id = Platform.OS === 'android' ? extra.admobAndroidRewardedId : extra.admobIosRewardedId;
  if (!id) throw new Error('Ödüllü reklam birimi kimliği tanımlı değil.');
  return id;
}

// Loaded lazily and only outside Expo Go; native modules do not exist there.
export function createNativeRewardedAdapter(): RewardedAdapter {
  return {
    async prepare() {
      const ads = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
      const info = await ads.AdsConsent.gatherConsent();
      if (!info.canRequestAds) throw new Error('Reklam isteme izni yok.');
      await ads.default().initialize();

      let nonPersonalized = true;
      try {
        const att = require('expo-tracking-transparency') as typeof import('expo-tracking-transparency');
        let { status } = await att.getTrackingPermissionsAsync();
        if (status === 'undetermined') ({ status } = await att.requestTrackingPermissionsAsync());
        nonPersonalized = status !== 'granted';
      } catch {
        nonPersonalized = true;
      }
      return { nonPersonalized };
    },

    load({ nonPersonalized }) {
      const ads = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
      const { RewardedAd, RewardedAdEventType, AdEventType, TestIds } = ads;
      const ad = RewardedAd.createForAdRequest(resolveAdUnitId(TestIds.REWARDED), {
        requestNonPersonalizedAdsOnly: nonPersonalized,
      });

      return new Promise<RewardedHandle>((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error('Reklam yükleme zaman aşımı.'));
        }, LOAD_TIMEOUT_MS);
        const offLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          cleanup();
          resolve({
            show: () => new Promise<'earned' | 'dismissed'>((done, fail) => {
              let earned = false;
              const offEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; });
              const offClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
                offEarned(); offClosed();
                done(earned ? 'earned' : 'dismissed');
              });
              ad.show().catch((error: unknown) => { offEarned(); offClosed(); fail(error); });
            }),
          });
        });
        const offError = ad.addAdEventListener(AdEventType.ERROR, (error: unknown) => {
          cleanup();
          reject(error instanceof Error ? error : new Error('Reklam yüklenemedi.'));
        });
        function cleanup() {
          clearTimeout(timer);
          offLoaded();
          offError();
        }
        ad.load();
      });
    },
  };
}
