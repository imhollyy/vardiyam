import type { ExpoConfig } from 'expo/config';

const TEST_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';
const TEST_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';

type AdmobIds = { iosAppId: string; rewardedId: string | null; androidAppId: string; androidRewardedId: string | null };

function resolveAndroidIds(): { androidAppId: string; androidRewardedId: string | null } {
  const appId = process.env.ADMOB_ANDROID_APP_ID;
  const rewardedId = process.env.ADMOB_ANDROID_REWARDED_ID;
  if (process.env.EAS_BUILD_PROFILE === 'production' && process.env.EAS_BUILD_PLATFORM === 'android'
    && (!appId?.startsWith('ca-app-pub-') || !rewardedId?.startsWith('ca-app-pub-'))) {
    // Kapalı test için engelleme yok: reklam yüklenemezse Analiz o oturum ücretsiz açılır.
    console.warn('UYARI: ADMOB_ANDROID_APP_ID / ADMOB_ANDROID_REWARDED_ID tanımlı değil; Android derlemesi test uygulama kimliğiyle, ödüllü reklamsız çıkar. Herkese açık yayından önce tanımla.');
  }
  return {
    androidAppId: appId?.startsWith('ca-app-pub-') ? appId : TEST_ANDROID_APP_ID,
    androidRewardedId: rewardedId?.startsWith('ca-app-pub-') ? rewardedId : null,
  };
}

function resolveAdmobIds(): AdmobIds {
  const android = resolveAndroidIds();
  const iosAppId = process.env.ADMOB_IOS_APP_ID;
  const rewardedId = process.env.ADMOB_IOS_REWARDED_ID;
  if (process.env.EAS_BUILD_PROFILE === 'production' && process.env.EAS_BUILD_PLATFORM !== 'android') {
    for (const [name, value] of [['ADMOB_IOS_APP_ID', iosAppId], ['ADMOB_IOS_REWARDED_ID', rewardedId]] as const) {
      if (!value || !value.startsWith('ca-app-pub-')) {
        throw new Error(
          `Production derlemesi için ${name} gerekli ve "ca-app-pub-" ile başlamalı. ` +
          'Tanımla: eas env:create --environment production --name ' + name,
        );
      }
    }
    return { iosAppId: iosAppId as string, rewardedId: rewardedId as string, ...android };
  }
  return { iosAppId: iosAppId?.startsWith('ca-app-pub-') ? iosAppId : TEST_IOS_APP_ID, rewardedId: rewardedId ?? null, ...android };
}

export default ({ config }: { config: ExpoConfig }): ExpoConfig => {
  const admob = resolveAdmobIds();
  return {
    ...config,
    name: config.name ?? 'Mesai Pusulasi',
    slug: config.slug ?? 'mesai-pusulasi',
    plugins: [
      ...(config.plugins ?? []),
      [
        'react-native-google-mobile-ads',
        {
          iosAppId: admob.iosAppId,
          androidAppId: admob.androidAppId,
          delayAppMeasurementInit: true,
          userTrackingUsageDescription:
            'Bu izin, sana daha ilgili reklamlar gösterebilmek için kullanılır. İzin vermesen de uygulamanın tüm özellikleri çalışır.',
        },
      ],
    ],
    extra: {
      ...config.extra,
      admobIosRewardedId: admob.rewardedId,
      admobAndroidRewardedId: admob.androidRewardedId,
      buildProfile: process.env.EAS_BUILD_PROFILE ?? null,
    },
  };
};
