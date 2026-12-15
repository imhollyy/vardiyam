import type { ExpoConfig } from 'expo/config';

const TEST_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';
const TEST_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';

export default ({ config }: { config: ExpoConfig }): ExpoConfig => ({
  ...config,
  name: config.name ?? 'Mesai Pusulasi',
  slug: config.slug ?? 'mesai-pusulasi',
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        iosAppId: process.env.ADMOB_IOS_APP_ID ?? TEST_IOS_APP_ID,
        androidAppId: TEST_ANDROID_APP_ID,
        delayAppMeasurementInit: true,
        userTrackingUsageDescription:
          'Bu izin, sana daha ilgili reklamlar gösterebilmek için kullanılır. İzin vermesen de uygulamanın tüm özellikleri çalışır.',
      },
    ],
  ],
  extra: {
    ...config.extra,
    admobIosRewardedId: process.env.ADMOB_IOS_REWARDED_ID ?? null,
    buildProfile: process.env.EAS_BUILD_PROFILE ?? null,
  },
});
