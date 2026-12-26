import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { CURRENT_SCHEMA_VERSION } from '@/src/data/migrations';

import { useAppDatabase, useDatabaseMaintenance, useNotifyDataReset } from '@/src/data/AppDatabaseProvider';
import { applyPreparedRestore, createBackupFile, prepareRestoreFile, type RestorePreview } from '@/src/data/backupService';
import { MAX_BACKUP_BYTES, validateBackupPassword } from '@/src/features/backup/backupContainer';
import { backupFileName, describeLastBackup, type LastBackupInfo } from '@/src/features/backup/lastBackup';
import { getLastBackupAt, saveLastBackupAt } from '@/src/data/appPreferencesRepository';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { fonts } from '@/src/theme/tokens';
import { PageHeading } from '@/src/components/ui/PageHeading';
import { Card, CardHeader } from '@/src/components/ui/Card';
import { ActionButton } from '@/src/components/ui/ActionButton';
import Ionicons from '@expo/vector-icons/Ionicons';

export default function BackupScreen() {
  const database = useAppDatabase();
  const { runDatabaseMaintenance, busy: maintenanceBusy } = useDatabaseMaintenance();
  const notifyDataReset = useNotifyDataReset();
  const router = useRouter();
  const { theme } = useAppTheme();
  const candidate = useRef<SQLite.SQLiteDatabase | null>(null);
  const [exportPassword, setExportPassword] = useState('');
  const [exportConfirm, setExportConfirm] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [backupInfo, setBackupInfo] = useState<LastBackupInfo | null>(null);

  useEffect(() => {
    let alive = true;
    void getLastBackupAt(database).then((v) => { if (alive) setBackupInfo(describeLastBackup(v, Date.now())); }).catch(() => undefined);
    return () => { alive = false; };
  }, [database]);

  useEffect(() => () => {
    void candidate.current?.closeAsync();
    candidate.current = null;
  }, []);

  const makeBackup = async () => {
    setError(null); setSuccess(null);
    try {
      validateBackupPassword(exportPassword);
      if (exportPassword !== exportConfirm) throw new Error('Parola onayı eşleşmiyor.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Yedekleme parolasını kontrol edin.');
      return;
    }
    setBusy(true);
    let file: File | null = null;
    let bytes: Uint8Array | null = null;
    try {
      bytes = await createBackupFile(database, exportPassword);
      file = new File(Paths.cache, backupFileName(new Date()));
      await file.write(bytes);
      bytes.fill(0);
      bytes = null;
      if (!(await Sharing.isAvailableAsync())) throw new Error('Bu cihazda güvenli dosya paylaşımı kullanılamıyor.');
      await Sharing.shareAsync(file.uri, { dialogTitle: 'Şifreli Mesai Pusulası yedeğini kaydet veya paylaş', mimeType: 'application/octet-stream', UTI: 'public.data' });
      const nowIso = new Date().toISOString();
      await saveLastBackupAt(database, nowIso).catch(() => undefined);
      setBackupInfo(describeLastBackup(nowIso, Date.now()));
      setSuccess(SAVED_MESSAGE);
    } catch {
      setError('Yedek oluşturulamadı veya paylaşım açılamadı. Veritabanında değişiklik yapılmadı.');
    } finally {
      bytes?.fill(0);
      if (file?.exists) file.delete();
      setExportPassword(''); setExportConfirm(''); setBusy(false);
    }
  };

  const chooseBackup = async () => {
    setError(null); setSuccess(null); setPreview(null);
    await candidate.current?.closeAsync().catch(() => undefined);
    candidate.current = null;
    const password = restorePassword;
    try {
      validateBackupPassword(password);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Yedekleme parolasını kontrol edin.');
      return;
    }

    setBusy(true);
    let pickedFile: File | null = null;
    let bytes: Uint8Array | null = null;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error('Yedek dosyası seçilmedi.');
      pickedFile = new File(asset.uri);
      if (!pickedFile.exists || pickedFile.size === null || pickedFile.size <= 0 || pickedFile.size > MAX_BACKUP_BYTES) {
        throw new Error('Yedek dosyası boş veya boyut sınırının dışında.');
      }
      bytes = await pickedFile.bytes();
      const restored = await prepareRestoreFile(bytes, password);
      bytes.fill(0); bytes = null;
      candidate.current = restored.stagedDatabase;
      setPreview(restored.preview);
    } catch (caught) {
      setError(caught instanceof Error && /Parola yanlış|sürümü desteklenmiyor|şema|bütünlük|ilişkisiz|koruma kuralları|biçimi/.test(caught.message)
        ? caught.message
        : 'Yedek okunamadı veya doğrulanamadı. Mevcut veriler değiştirilmedi.');
    } finally {
      bytes?.fill(0);
      if (pickedFile?.exists) pickedFile.delete();
      setBusy(false);
    }
  };

  const restore = async () => {
    const staged = candidate.current;
    const selectedPreview = preview;
    if (!staged || !selectedPreview) return;
    setError(null); setSuccess(null); setBusy(true);
    try {
      await runDatabaseMaintenance((current, controls) => applyPreparedRestore(current, staged, selectedPreview, controls));
      await staged.closeAsync();
      candidate.current = null;
      setPreview(null); setRestorePassword('');
      setSuccess('Yedek geri yüklendi. Uygulama mevcut kayıtlarla yeniden açıldı.');
    } catch {
      setError('Geri yükleme tamamlanmadı. Önceki veriler geri yüklendi veya güvenlik kopyası korundu.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRestore = () => Alert.alert(
    'Mevcut verilerin değişecek',
    `Bu işlem mevcut vardiya, çalışma, ücret, bordro ve ödeme kayıtlarının yerine yedekteki verileri koyar; birleştirme yapmaz. Yedek ${preview?.recordCount ?? 0} kayıt içeriyor. Devam edilsin mi?`,
    [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Yedekle değiştir', style: 'destructive', onPress: () => void restore() },
    ],
  );

  const wipe = async () => {
    setError(null); setSuccess(null); setBusy(true);
    await candidate.current?.closeAsync().catch(() => undefined);
    candidate.current = null;
    setPreview(null);
    setRestorePassword('');
    try {
      const { resetAllData, cleanupLocalArtifacts } = await import('@/src/data/resetRepository');
      await resetAllData(database);
      await cleanupLocalArtifacts();
      notifyDataReset();
      setSuccess('Uygulamadaki yerel veriler kaldırıldı; boş veritabanı hazır.');
    } catch {
      setError('Veriler silinemedi. Lütfen tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  };

  const confirmWipe = () => Alert.alert(
    'Son onay: tüm veriler silinsin mi?',
    'Vardiya planları, çalışma kayıtları, ücret ayarları, onaylı hesaplar, bordro netleri ve ödeme geçmişi bu cihazdan kaldırılacak. Bu işlem geri alınamaz. Cihaz dışına kaydettiğin yedekler etkilenmez.',
    [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Tüm verilerimi sil', style: 'destructive', onPress: () => void wipe() },
    ],
  );

  const startWipe = () => Alert.alert(
    'Önce yedek almak ister misin?',
    'Silme işlemi yalnızca bu uygulamadaki yerel verileri kaldırır. İstersen önce şifreli yedek oluşturabilirsin.',
    [
      { text: 'İptal', style: 'cancel' },
      { text: 'Yedekleme ekranında kal', style: 'default' },
      { text: 'Silme adımına geç', style: 'destructive', onPress: confirmWipe },
    ],
  );

  return (
    <ScrollView contentContainerStyle={[styles.screen, { backgroundColor: theme.background }]} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" accessibilityLabel="Ayarlar ekranına dön" onPress={() => router.back()} style={styles.back}>
        <Text style={{ color: theme.ink, fontFamily: fonts.bold }}>‹ Ayarlar</Text>
      </Pressable>
      <PageHeading eyebrow="VERİ GÜVENLİĞİ" title="Yedekleme ve veriler" subtitle="Dosyan cihazında oluşturulur; dışa aktarırken güvenli konum seç." />
      <Text style={[styles.body, { color: theme.muted }]}>Yedek cihazında oluşturulur. Vardiya, çalışma, ücret, bordro ve ödeme kayıtların içeride şifrelenir. Parolanı bu dosyadan ayrı ve güvenli yerde sakla; unutursan yedek açılamaz.</Text>

      {backupInfo ? <LastBackupBanner info={backupInfo} /> : null}

      <Card>
        <CardHeader icon="cloud-outline" title={`${CLOUD_NAME}'a nasıl kaydedilir?`} />
        <Text style={[styles.body, { color: theme.muted }]}>{CLOUD_STEPS}</Text>
      </Card>

      <Card>
        <CardHeader icon="lock-closed-outline" title="Şifreli yedek oluştur" />
        <Text style={[styles.body, { color: theme.muted }]}>En az 12 karakterlik bir parola belirle. Sonraki sistem menüsünde Dosyalar veya başka bir konuma kaydedebilirsin.</Text>
        <TextInput accessibilityLabel="Yeni yedek parolası" value={exportPassword} onChangeText={setExportPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.input, { borderColor: theme.border, color: theme.ink }]} placeholder="Yedek parolası" placeholderTextColor={theme.muted} />
        <TextInput accessibilityLabel="Yedek parolası onayı" value={exportConfirm} onChangeText={setExportConfirm} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.input, { borderColor: theme.border, color: theme.ink }]} placeholder="Parolayı tekrar yaz" placeholderTextColor={theme.muted} />
        <ActionButton label="Şifreli yedek oluştur" disabled={busy || maintenanceBusy} onPress={() => void makeBackup()} variant="secondary" icon="lock-closed-outline" />
      </Card>

      <Card>
        <CardHeader icon="cloud-download-outline" title="Yedekten geri yükle" />
        <Text style={[styles.body, { color: theme.muted }]}>Yedek dosyanı seçip parolasını gir. Dosya doğrulanmadan mevcut veriler değişmez.</Text>
        <TextInput accessibilityLabel="Yedek dosyasının parolası" value={restorePassword} onChangeText={setRestorePassword} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.input, { borderColor: theme.border, color: theme.ink }]} placeholder="Yedek parolası" placeholderTextColor={theme.muted} />
        <ActionButton label="Yedek dosyası seç ve doğrula" disabled={busy || maintenanceBusy} onPress={() => void chooseBackup()} variant="secondary" icon="folder-open-outline" />
        {preview ? (
          <View style={[styles.preview, { borderColor: theme.border }]}>
            <Text style={[styles.previewTitle, { color: theme.ink }]}>Yedek doğrulandı</Text>
            <Text style={[styles.body, { color: theme.muted }]}>Şema v{preview.databaseSchemaVersion} → v{CURRENT_SCHEMA_VERSION} · SQLite {preview.sqliteVersion}</Text>
            <Text style={[styles.body, { color: theme.muted }]}>{new Date(preview.createdAtUtc).toLocaleString('tr-TR')} · {preview.recordCount} kayıt</Text>
            <Text style={[styles.hint, { color: theme.muted }]}>Geri yüklemek mevcut tüm uygulama verilerinin yerine geçer. Devam etmeden önce ikinci onay alınır.</Text>
            <ActionButton label="Bu yedeği geri yükle" disabled={busy || maintenanceBusy} onPress={confirmRestore} variant="destructive" icon="cloud-upload-outline" />
          </View>
        ) : null}
      </Card>

      <Card>
        <CardHeader icon="trash-outline" title="Tüm verilerimi sil" />
        <Text style={[styles.body, { color: theme.muted }]}>Yerel veritabanı kapatılır, uygulama verileri ve SQLite yan dosyaları kaldırılır, ardından boş v{CURRENT_SCHEMA_VERSION} veritabanı açılır. Telefon hafızasındaki fiziksel blokların adli düzeyde üzerine yazılacağı garanti edilemez.</Text>
        <ActionButton label="Tüm verilerimi sil…" disabled={busy || maintenanceBusy} onPress={startWipe} variant="destructive" icon="trash-outline" />
      </Card>

      {busy || maintenanceBusy ? <View accessibilityLiveRegion="polite" style={styles.status}><ActivityIndicator color={theme.ink} /><Text style={{ color: theme.muted }}>Veri işlemi sürüyor; uygulamayı kapatma…</Text></View> : null}
      {error ? <Text accessibilityRole="alert" style={[styles.feedback, { color: theme.danger }]}>{error}</Text> : null}
      {success ? <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: theme.ink }]}>{success}</Text> : null}
    </ScrollView>
  );
}

const IS_ANDROID = Platform.OS === 'android';
const CLOUD_NAME = IS_ANDROID ? 'Google Drive' : 'iCloud Drive';
const CLOUD_STEPS = IS_ANDROID
  ? '1. Aşağıda parolanı girip "Şifreli yedek oluştur"a dokun.\n2. Açılan menüde Drive\'ı seç (veya "Cihaza kaydet" ile bir klasöre).\n3. Klasörü seçip Kaydet\'e dokun.\nTelefon değiştirdiğinde ya da uygulamayı yeniden kurduğunda "Yedekten geri yükle" ile aynı dosyayı Google Drive\'dan seçebilirsin.'
  : '1. Aşağıda parolanı girip "Şifreli yedek oluştur"a dokun.\n2. Açılan menüde "Dosyalar\'a Kaydet"i seç.\n3. iCloud Drive içinde bir klasör seçip Kaydet\'e dokun.\nTelefon değiştirdiğinde ya da uygulamayı yeniden kurduğunda "Yedekten geri yükle" ile aynı dosyayı iCloud Drive\'dan seçebilirsin.';
const SAVED_MESSAGE = IS_ANDROID
  ? 'Paylaşım menüsü kapandı. Drive\'ı seçtiysen yedeğin Google Drive\'da; Drive uygulamasından kontrol edebilirsin.'
  : 'Paylaşım menüsü kapandı. "Dosyalar\'a Kaydet" → iCloud Drive seçtiysen yedeğin iCloud\'da; Dosyalar uygulamasından kontrol edebilirsin.';

function LastBackupBanner({ info }: { info: LastBackupInfo }) {
  const { theme } = useAppTheme();
  const color = info.stale ? theme.warning : theme.success;
  return (
    <View accessible accessibilityLabel={info.stale ? `${info.label}. Yedek almanı öneririz.` : info.label} style={[styles.banner, { borderColor: color }]}>
      <Ionicons accessible={false} name={info.stale ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={18} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: theme.ink, fontFamily: fonts.semiBold }}>{info.label}</Text>
        {info.stale ? <Text style={[styles.hint, { color: theme.muted }]}>{`Verilerin yalnızca bu telefonda. Ayda bir yedek alıp ${CLOUD_NAME}'a kaydetmeni öneririz.`}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12 },
  screen: { padding: 20, gap: 16, paddingBottom: 36 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  body: { fontSize: 14, lineHeight: 21 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 },
  preview: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  previewTitle: { fontSize: 16, fontFamily: fonts.extraBold },
  hint: { fontSize: 13, lineHeight: 19 },
  feedback: { fontSize: 14, lineHeight: 21, fontFamily: fonts.bold },
  status: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
