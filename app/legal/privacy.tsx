import { StyleSheet, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import * as Linking from 'expo-linking';
import { APP_NAME, DEVELOPER_NAME, LEGAL_URLS, SUPPORT_EMAIL } from '@/src/config/app';
import { fonts, layout } from '@/src/theme/tokens';
import { Screen } from '@/src/components/ui/Screen';
import { Card } from '@/src/components/ui/Card';
import { PageHeading } from '@/src/components/ui/PageHeading';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Kısaca',
    body: `Girdiğin maaş, vardiya, mesai ve izin bilgileri yalnızca cihazında saklanır; bize ya da başka bir şirkete gönderilmez. ${APP_NAME}'nda üyelik, kendi sunucumuz, kullanım analitiği veya çökme raporlama aracı yoktur. Geliştirici ve veri sorumlusu: ${DEVELOPER_NAME}.`,
  },
  {
    title: 'Cihazında saklanan bilgiler',
    body: '• Maaş, maaş türü ve günü, zam geçmişi, BES tercihi, ek gelirler\n• Çalışma düzeni, vardiyalar, işe başlama tarihi\n• Mesai, geç kalma, izin kayıtları ve notlar\n• Yıllık izin bakiyesi ve uygulama tercihleri\n\nHesaplamalar tamamen cihazında yapılır. Apple veya Google cihaz yedeklemesini açtıysan bu veriler ilgili şirketin koşullarına göre o yedeğe dahil olabilir.',
  },
  {
    title: 'Şifreli yedek',
    body: 'Yedek dosyası senin belirlediğin parolayla şifrelenir ve nereye kaydedileceğine sen karar verirsin. Parolanı bilmeyiz; unutursan yedek açılamaz.',
  },
  {
    title: 'Reklamlar (ücretsiz sürüm)',
    body: 'Analiz\'i açmak için isteğe bağlı ödüllü reklam izleyebilirsin. Reklamlar Google AdMob ile gösterilir ve altyapı yalnızca "Reklam izle"ye bastığında başlar. Google; cihaz tanımlayıcıları (izin verirsen IDFA), IP adresi ve buradan çıkarılan yaklaşık konum, cihaz bilgisi, reklam etkileşimi, performans ve tanılama verilerini işleyebilir. İzleme iznini vermezsen kişiselleştirilmemiş reklam gösterilir. Maaş ve diğer kayıtların reklam hizmetine gönderilmez. Pro\'da reklam altyapısı hiç yüklenmez.',
  },
  {
    title: 'Satın alma (Pro)',
    body: 'Ödeme Apple (App Store) veya Google (Google Play) tarafından işlenir; kart bilgilerin bize ulaşmaz. Pro durumu cihazında mağazanın satın alma sistemiyle doğrulanır.',
  },
  {
    title: 'Toplamadıklarımız',
    body: 'Konum, rehber, fotoğraf, kamera, mikrofon, sağlık verisi, ad, telefon veya e-posta istemeyiz.',
  },
  {
    title: 'Verilerini silme',
    body: 'Ayarlar > "Tüm verileri sıfırla" ya da Yedekleme ve veriler > "Tüm verilerimi sil" ile cihazındaki tüm verileri kalıcı olarak silebilirsin. Uygulamayı kaldırmak da verileri siler.',
  },
  {
    title: 'İletişim',
    body: `Soruların ve KVKK kapsamındaki talepler için: ${SUPPORT_EMAIL}`,
  },
];

export default function PrivacyScreen() {
  const { theme } = useAppTheme();
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <PageHeading eyebrow="YASAL" title="Gizlilik Politikası" />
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
        accessibilityLabel="Gizlilik Politikası tam metnini tarayıcıda aç"
        onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}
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
