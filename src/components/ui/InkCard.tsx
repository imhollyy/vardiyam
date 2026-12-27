import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { AmountText } from './AmountText';
import { fonts, layout, shiftPalette } from '@/src/theme/tokens';
import { trUpper } from '@/src/utils/text';

type InkCardProps = {
  eyebrow: string;
  amount: string;
  daysLabel?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Tutar gizli mi. onToggleHidden verilirse tutarın yanında göz butonu çıkar. */
  hidden?: boolean;
  onToggleHidden?: () => void;
};

export function InkCard({ eyebrow, amount, daysLabel, children, onPress, style, hidden = false, onToggleHidden }: InkCardProps) {
  const { theme, mode } = useAppTheme();
  const dayPalette = shiftPalette.day[mode];

  const content = (
    <View style={[{ backgroundColor: theme.inkCard, borderRadius: layout.radius.block, padding: 20, gap: 10 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.onInk, opacity: 0.7, letterSpacing: 0.5 }}>
          {trUpper(eyebrow)}
        </Text>
        {daysLabel ? (
          <View style={{ backgroundColor: dayPalette.background, borderRadius: layout.radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: dayPalette.text }}>{daysLabel}</Text>
          </View>
        ) : null}
      </View>
      {onToggleHidden ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flexShrink: 1 }}>
            <AmountText value={hidden ? '••••• ₺' : amount} size="large" color={theme.onInk} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Tutarı göster' : 'Tutarı gizle'}
            hitSlop={8}
            onPress={onToggleHidden}
            style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 0.85 })}
          >
            <Ionicons accessible={false} name={hidden ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.onInk} />
          </Pressable>
        </View>
      ) : (
        <AmountText value={amount} size="large" color={theme.onInk} />
      )}
      {children}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}>
      {content}
    </Pressable>
  );
}

export function InkCardRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{children}</View>;
}

export function InkCardStat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.body, color: color ?? theme.onInk, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text style={{ fontFamily: fonts.medium, fontSize: 11, color: theme.onInk, opacity: 0.6 }}>{label}</Text>
    </View>
  );
}
