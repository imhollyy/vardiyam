import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ActionButton } from '@/src/components/ui/ActionButton';
import { Card } from '@/src/components/ui/Card';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { fonts, layout } from '@/src/theme/tokens';
import { usePremium } from './PremiumProvider';

const PLACEHOLDER_BARS = [0.5, 0.8, 0.35, 0.95, 0.6, 0.72];

export function LockedAnalysisCard() {
  const { theme } = useAppTheme();
  const { watchRewardedAd, adLoading, purchasePro, restorePurchases, proPriceLabel } = usePremium();

  return (
    <Card>
      <View style={{ gap: 14 }}>
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 56, opacity: 0.18 }}
        >
          {PLACEHOLDER_BARS.map((ratio, index) => (
            <View key={index} style={{ flex: 1, height: 56 * ratio, borderRadius: 4, backgroundColor: theme.ink }} />
          ))}
        </View>

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons accessible={false} name="lock-closed-outline" size={18} color={theme.ink} />
            <Text accessibilityRole="header" style={{ fontFamily: fonts.extraBold, fontSize: layout.type.heading, color: theme.ink }}>
              Detaylı analiz kilitli
            </Text>
          </View>
          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 20 }}>
            Mesai grafikleri, kesinti dağılımı, yıllık izin ve tazminat tahminini görmek için bir reklam izle ya da Pro&apos;ya geç.
          </Text>
        </View>

        <View style={{ gap: 4 }}>
          <ActionButton
            label={adLoading ? 'Reklam yükleniyor…' : 'Reklam izle ve aç'}
            icon="play-circle-outline"
            onPress={() => void watchRewardedAd()}
            disabled={adLoading}
            variant="primary"
          />
          <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: theme.muted, textAlign: 'center' }}>
            Bu oturum boyunca açık kalır
          </Text>
        </View>

        <View style={{ gap: 4 }}>
          <ActionButton
            label={proPriceLabel ? `Pro'ya geç · ${proPriceLabel}` : "Pro'ya geç"}
            icon="sparkles-outline"
            onPress={() => void purchasePro()}
            variant="secondary"
          />
          <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: theme.muted, textAlign: 'center' }}>
            Tek seferlik ödeme · reklamsız · kalıcı erişim
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Satın alımları geri yükle"
          onPress={() => void restorePurchases()}
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.accent }}>
            Satın alımları geri yükle
          </Text>
        </Pressable>

        <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: theme.muted, lineHeight: 17 }}>
          Satın alım mağaza hesabına (Apple veya Google) bağlıdır; telefon değiştirsen veya uygulamayı silip yeniden yüklesen de &apos;Satın alımları geri yükle&apos; ile geri gelir.
        </Text>
      </View>
    </Card>
  );
}
