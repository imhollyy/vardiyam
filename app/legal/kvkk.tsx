import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import * as Linking from 'expo-linking';
import { DEVELOPER_NAME, LEGAL_URLS, SUPPORT_EMAIL } from '@/src/config/app';
import { fonts, layout } from '@/src/theme/tokens';
import { Screen } from '@/src/components/ui/Screen';
import { Card } from '@/src/components/ui/Card';
import { PageHeading } from '@/src/components/ui/PageHeading';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Veri sorumlusu',
    body: `${DEVELOPER_NAME} · ${SUPPORT_EMAIL}`,
  },
  {
    title: 'Uygulamaya girdiğin bilgiler',
    body: 'Maaş, vardiya, mesai, izin, ek gelir, işe başlama tarihi ve notların yalnızca cihazında işlenir; veri sorumlusuna veya üçüncü kişilere aktarılmaz. Amaç: hesapları sana göstermek. Hukuki sebep: sözleşmenin kurulması ve ifası (m.5/2-c).',
  },
  {
    title: 'Pro satın alma',
    body: 'Ödeme Apple veya Google tarafından yürütülür; Pro durumu cihazında doğrulanır. Hukuki sebep: sözleşmenin ifası (m.5/2-c).',
  },
  {
    title: 'Ödüllü reklam (ücretsiz sürüm)',
    body: 'Reklam izlemeyi seçtiğinde Google LLC (AdMob); cihaz tanımlayıcıları (izin verirsen IDFA), IP adresi ve buradan çıkarılan yaklaşık konum, cihaz bilgisi, reklam etkileşim, performans ve tanılama verilerini reklamı göstermek, ölçmek ve dolandırıcılığı önlemek için işler; veriler yurt dışındaki sunuculara aktarılabilir. Kişiselleştirilmiş reklam ve izleme için hukuki sebep açık rızandır (m.5/1); kişiselleştirilmemiş reklam için meşru menfaattir (m.5/2-f). Reklam izlemezsen veya Pro kullanıyorsan aktarım olmaz.',
  },
  {
    title: 'Saklama süresi',
    body: 'Cihazındaki veriler sen silene veya uygulamayı kaldırana kadar saklanır. Google ve Apple\'ın işlediği veriler kendi politikalarına tabidir.',
  },
  {
    title: 'Hakların (m.11)',
    body: `Verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, amacını öğrenme, aktarıldığı kişileri bilme, düzeltme, silme veya yok etme isteme, bunların aktarılan kişilere bildirilmesini isteme, otomatik analiz sonucuna itiraz ve zararın giderilmesini talep etme hakların vardır. Taleplerini ${SUPPORT_EMAIL} adresine iletebilirsin; en geç 30 gün içinde yanıtlanır. İzleme iznini iOS Ayarlar > Gizlilik ve Güvenlik > İzleme bölümünden geri alabilirsin.`,
  },
];

export default function KvkkScreen() {
  const { theme } = useAppTheme();
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <PageHeading eyebrow="YASAL" title="KVKK Aydınlatma Metni" />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={() => router.back()} style={styles.closeButton}>
          <Ionicons name="close" size={22} color={theme.muted} />
        </Pressable>
      </View>

      {SECTIONS.map((section) => (
        <Card key={section.title}>
          <Text style={[styles.heading, { color: theme.ink }]}>{section.title}</Text>
          <Text style={[styles.body, { color: theme.ink }]}>{section.body}</Text>
        </Card>
      ))}

      <Pressable
        accessibilityRole="link"
        accessibilityLabel="KVKK Aydınlatma Metni tam metnini tarayıcıda aç"
        onPress={() => void Linking.openURL(LEGAL_URLS.kvkk)}
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={[styles.draft, { color: theme.muted, textDecorationLine: 'underline', fontStyle: 'normal' }]}>Tam metni tarayıcıda aç</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  heading: { fontSize: layout.type.section, fontFamily: fonts.bold },
  body: { fontSize: layout.type.body, lineHeight: 24 },
  draft: { fontSize: layout.type.caption, fontStyle: 'italic', textAlign: 'center' },
});
