import type { ExpoConfig } from 'expo/config';

const TEST_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';
const TEST_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';

function resolveAdmobIds(): { iosAppId: string; rewardedId: string | null } {
  const iosAppId = process.env.ADMOB_IOS_APP_ID;
  const rewardedId = process.env.ADMOB_IOS_REWARDED_ID;
  if (process.env.EAS_BUILD_PROFILE === 'production') {
    for (const [name, value] of [['ADMOB_IOS_APP_ID', iosAppId], ['ADMOB_IOS_REWARDED_ID', rewardedId]] as const) {
      if (!value || !value.startsWith('ca-app-pub-')) {
        throw new Error(
          `Production derlemesi için ${name} gerekli ve "ca-app-pub-" ile başlamalı. ` +
          'Tanımla: eas env:create --environment production --name ' + name,
        );
      }
    }
    return { iosAppId: iosAppId as string, rewardedId: rewardedId as string };
  }
  return { iosAppId: iosAppId ?? TEST_IOS_APP_ID, rewardedId: rewardedId ?? null };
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
          androidAppId: TEST_ANDROID_APP_ID,
          delayAppMeasurementInit: true,
          userTrackingUsageDescription:
            'Bu izin, sana daha ilgili reklamlar gösterebilmek için kullanılır. İzin vermesen de uygulamanın tüm özellikleri çalışır.',
        },
      ],
    ],
    extra: {
      ...config.extra,
      admobIosRewardedId: admob.rewardedId,
      buildProfile: process.env.EAS_BUILD_PROFILE ?? null,
    },
  };
};
