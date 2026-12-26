# Mesai Pusulası — App Store yayın hazırlığı

Geliştirici: **Emre YILDIRIM** · Destek: **emreyildirim24@yandex.com**
Bundle ID: `com.imhollyy.mesaipusulasi` · Pro ürün kimliği: `com.imhollyy.mesaipusulasi.pro`

---

## 0. Sıralı yapılacaklar listesi

| # | İş | Kim | Durum |
|---|---|---|---|
| 1 | GitHub Pages'i aç: Repo → Settings → Pages → *Deploy from a branch* → `gh-pages` / `/ (root)` → Save | Emre | ⏳ |
| 2 | 1–2 dk sonra https://imhollyy.github.io/vardiyam/ açılıyor mu kontrol et | Emre | ⏳ |
| 3 | App Store Connect → Business: Paid Apps sözleşmesi + banka + W-8BEN vergi formu | Emre | ⏳ |
| 4 | AdMob: hesap, iOS uygulaması, ödüllü reklam birimi → `eas env:create --environment production` ile `ADMOB_IOS_APP_ID` ve `ADMOB_IOS_REWARDED_ID` | Emre | ⏳ |
| 5 | AdMob → Gizlilik ve mesajlaşma: GDPR mesajı + IDFA açıklama mesajı oluştur, yayınla | Emre | ⏳ |
| 6 | App Store Connect → Uygulama kaydı (aşağıdaki §1 metinleri) | Emre | ⏳ |
| 7 | Uygulama içi satın alma ürününü oluştur (§4) | Emre | ⏳ |
| 8 | Sandbox test hesabı + `eas build --profile development` → gerçek satın alma, geri yükleme ve test reklamı denemesi | Emre + Claude | ⏳ |
| 9 | Ocak 2027: asgari ücret, kıdem tavanı ve vergi dilimleri güncellemesi | Claude | Ocak başı |
| 10 | `eas build --profile production` → `eas submit` → TestFlight'ta birkaç gün kullanım | Emre | ⏳ |
| 11 | Ekran görüntüleri (§5), App Privacy (§2), yaş derecelendirmesi (§3), inceleme notu (§6) → İncelemeye gönder | Emre | ⏳ |

> **Not:** Yasal metinler özenle hazırlandı, ancak hukuki görüş yerine geçmez. Özellikle KVKK aydınlatma metnindeki yurt dışı aktarım (Google AdMob) kısmını yayından önce bir avukata ya da KVKK danışmanına kısaca kontrol ettirmen önerilir.

---

## 1. App Store Connect — Uygulama bilgileri

| Alan | Değer |
|---|---|
| Ad (≤30) | `Mesai Pusulası` |
| Alt başlık (≤30) | `Vardiya, mesai ve maaş takibi` (29) |
| Birincil kategori | Finans |
| İkincil kategori | İş |
| Gizlilik Politikası URL | https://imhollyy.github.io/vardiyam/gizlilik.html |
| Destek URL | https://imhollyy.github.io/vardiyam/destek.html |
| Pazarlama URL (isteğe bağlı) | https://imhollyy.github.io/vardiyam/ |
| Telif hakkı | `2026 Emre YILDIRIM` |
| Lisans sözleşmesi | Apple Standart EULA (kullanım koşulları sayfası buna atıf yapıyor) |
| Fiyat | Ücretsiz (uygulama içi satın almalı) |

**Anahtar kelimeler (≤100, virgülle, boşluksuz)** — 97 karakter:
```
vardiya,fazla mesai,maaş hesaplama,bordro,yıllık izin,kıdem tazminatı,ihbar,net maaş,puantaj,izin
```

**Tanıtım metni (≤170)** — her zaman güncellenebilir:
```
Vardiyanı, fazla mesaini ve izinlerini işaretle; bu ayki tahmini net maaşını, yıllık izin bakiyeni ve tazminat tahminini anında gör. Üyelik yok, verilerin telefonunda.
```

**Açıklama:**
```
Mesai Pusulası, vardiyalı ya da sabit saatli çalışanlar için vardiya, fazla mesai, izin ve maaş takibini tek yerde toplar. Bordro gelmeden bu ay ne kadar kazanacağını tahmin et, mesailerini kaybetme, izin hakkını takip et.

VARDİYA TAKVİMİ
• Sabit gündüz, 2'li veya 3'lü vardiya düzenini birkaç adımda kur
• Takvimde her günün vardiyasını renkleriyle gör
• Vardiya değişikliği geçmişini bozmadan yeni düzene geç
• Resmî tatiller ve yarım gün arifeler takvimde hazır; köprü izin önerileri

FAZLA MESAİ VE MAAŞ
• Fazla mesai, hafta tatili ve resmî tatil çalışması otomatik hesaplanır
• Mesai oranlarını işyerine göre değiştir (%50, %100 veya kendi oranın)
• Bu ayki tahmini brüt ve net maaşın; SGK, gelir vergisi, damga vergisi ve asgari ücret istisnası dahil
• Zam geçmişi, BES kesintisi ve ek gelirler (yemek, yol, ikramiye)
• Maaş gününe kaç gün kaldığını gör; toplum içinde tutarı tek dokunuşla gizle

İZİN TAKİBİ
• Yıllık izin bakiyeni gir; takvimde işaretlediğin izinler otomatik düşülür
• İşe giriş yıldönümünde yasal izin hakkın (14/20/26 gün) kendiliğinden eklenir
• Yarım gün ve saatlik izin; saatlik iznin mesaiden mi maaştan mı düşeceğini sen seç

ANALİZ VE TAZMİNAT (Pro veya ödüllü reklamla)
• Yıllık kazanç, mesai ve vardiya dağılımı
• Kıdem ve ihbar tazminatı tahmini: brüt, kesintiler ve ele geçen tutar ayrı ayrı; güncel kıdem tavanıyla
• Bir sonraki kıdem yılına ve ihbar dilimine kalan süre

GİZLİLİK
• Üyelik yok, giriş yok
• Maaş ve çalışma bilgilerin yalnızca telefonunda saklanır, bize gönderilmez
• Parolalı, şifreli yedek dosyası ile telefon değiştirirken verilerini taşı

MESAİ PUSULASI PRO
Tek seferlik satın alma; abonelik yok. Analiz sayfasını kalıcı açar, reklamları kaldırır ve sonraki Pro özelliklerini kapsar.

Not: Hesaplamalar tahminidir; resmî bordro veya hukuki görüş yerine geçmez.

Kullanım Koşulları: https://imhollyy.github.io/vardiyam/kullanim-kosullari.html
Gizlilik Politikası: https://imhollyy.github.io/vardiyam/gizlilik.html
```

---

## 2. App Privacy (Uygulama Gizliliği) formu

**"Do you or your third-party partners collect data from this app?" → Yes** (Google AdMob nedeniyle).

Uygulamanın kendisi hiçbir veri toplamaz; aşağıdakilerin tamamı **Google Mobile Ads SDK** içindir. Google'ın kendi beyan rehberine dayanıyor (developers.google.com/admob/ios/privacy/data-disclosure).

| Veri türü | Amaç | Kullanıcıya bağlı mı? | İzleme (tracking) için mi? |
|---|---|---|---|
| **Location → Coarse Location** (IP'den tahmini) | Third-Party Advertising, Analytics | Hayır | Hayır |
| **Identifiers → Device ID** (IDFA) | Third-Party Advertising, Analytics | Hayır | **Evet** |
| **Usage Data → Product Interaction** | Third-Party Advertising, Analytics | Hayır | Hayır |
| **Usage Data → Advertising Data** | Third-Party Advertising, Analytics | Hayır | **Evet** |
| **Diagnostics → Crash Data** | Analytics | Hayır | Hayır |
| **Diagnostics → Performance Data** | Third-Party Advertising, Analytics | Hayır | Hayır |

- **Toplanmayanlar:** Contact Info, Health, Financial Info, Contacts, User Content, Browsing/Search History, Sensitive Info, Purchases. Satın alma Apple'da kalıyor, bize gelmiyor.
- **Tracking:** Device ID ve Advertising Data izin verildiğinde izleme amaçlı kullanılabildiği için "Evet" işaretlenir. Bu yüzden uygulama ATT iznini zaten soruyor.
- **Önemli:** Maaş ve çalışma verileri **Financial Info** olarak işaretlenmez. Bu veriler cihazdan çıkmıyor; Apple'ın tanımında "collect" yalnızca cihaz dışına iletilen veriyi kapsıyor.

---

## 3. Yaş derecelendirmesi

Tüm sorulara **Yok / Hayır**:
- Şiddet, cinsellik, kumar, alkol, korku, tıbbi bilgi: Yok
- Sınırsız web erişimi: Hayır
- Kullanıcı tarafından oluşturulan içerik: Hayır
- Reklam: **Evet**. Yeni formda bu soru var.

Beklenen sonuç **4+**. "Made for Kids" seçilmeyecek; uygulama çocuklara yönelik değil.

---

## 4. Uygulama içi satın alma ürünü

| Alan | Değer |
|---|---|
| Tür | Non-Consumable |
| Referans adı | Mesai Pusulası Pro |
| Ürün kimliği | `com.imhollyy.mesaipusulasi.pro` |
| Fiyat | ~200 ₺'ye en yakın kademe (ör. 199,99 ₺) |
| Görünen ad (TR) | Mesai Pusulası Pro |
| Açıklama (TR, ≤45) | `Analiz kalıcı açık, reklamsız, tek seferlik` (43) |
| İnceleme ekran görüntüsü | Analiz sayfasındaki kilit kartı ("Pro'ya geç" butonu görünür halde) |
| İnceleme notu | "Unlocks the full Analysis tab permanently and removes rewarded ads. One-time purchase, restorable via Settings → Mesai Pusulası Pro → Satın alımları geri yükle." |

> İlk sürümde IAP ürünü, uygulama sürümüyle **birlikte** incelemeye gönderilmeli: Sürüm sayfasında "In-App Purchases" bölümünden ürünü seç.

---

## 5. Ekran görüntüleri

**Gerekli boyutlar:**
- 6,9" (1320 × 2868; iPhone 16/17 Pro Max simülatörü)
- 6,5" (1284 × 2778)

En az 3, ideal 6 görüntü. Önerilen sıra ve üst başlıklar:

1. **Ana sayfa:** "Bu ay ne kazanacağını bordrodan önce gör"
2. **Takvim (vardiya renkleri + resmî tatil çipi):** "Vardiyan, mesain, iznin tek takvimde"
3. **Gün düzenleme (mesai girişi):** "Fazla mesaini saniyeler içinde işaretle"
4. **Kazanç dökümü (SGK, vergi, istisna):** "Kesintiler kalem kalem, asgari ücret istisnası dahil"
5. **Ayarlar → Yıllık izin:** "Yıllık izin bakiyen kendiliğinden güncellenir"
6. **Analiz → Tazminat:** "Kıdem ve ihbar tazminatını tahmin et"

İpuçları:
- Gerçek maaşını kullanma; örnek veriyle ekran al (ör. 45.000 ₺).
- Saat 9:41, pil dolu.
- Açık tema tercih et.

---

## 6. App Review bilgileri

- **Oturum açma gerekli mi:** Hayır.
- **İletişim:** Emre YILDIRIM · emreyildirim24@yandex.com · (telefon numaran)
- **Not (İngilizce):**
```
Mesai Pusulası is a shift, overtime and salary tracker for workers in Turkey. All user data is stored locally on the device; there is no account or server.

How to test:
1. Complete the quick setup (every step can be skipped).
2. Home shows the estimated net pay for the current pay period; the eye icon hides the amount.
3. Calendar: tap a day to add overtime or leave.
4. Analysis tab: the yearly summary is free; the detailed sections are locked. Tap "Reklam izle ve aç" to watch a rewarded ad (unlocks for the current session) or "Pro'ya geç" to buy the one-time Pro purchase.
5. Restore: Settings → Mesai Pusulası Pro → "Satın alımları geri yükle".

Ads are served by Google AdMob only when the user taps "Reklam izle". The App Tracking Transparency prompt is shown before the first ad; if declined, only non-personalized ads are requested. Pro users never load the ads SDK.
```

---

## 7. Şifreleme (Export Compliance)

`app.json` içinde `ITSAppUsesNonExemptEncryption: false` zaten tanımlı. Uygulama yalnızca yedek dosyasını kullanıcının parolasıyla korumak için işletim sisteminin standart AES şifrelemesini ve PBKDF2'yi kullanıyor. Bu, muaf (exempt) kategoride kabul ediliyor. App Store Connect ayrıca sorarsa: "Yalnızca muaf şifreleme kullanıyor" seçilir.

---

## 8. Yayın sonrası: sonraki sürüm adayları

- iCloud otomatik şifreli yedek (Pro). İlk sürüm dışında bırakıldı.
- Kazanç ve Analiz'de de tutar gizleme
- Android sürümü (Google Play + AdMob Android kimliği)
- Proje anayasasının (PROJECT_CONSTITUTION.md) reklam/Pro fiyatı kararlarıyla güncellenmesi (ADR-015)

## Android — Google Play kapalı test

1. Play Console → Uygulama oluştur: ad "Mesai Pusulası", dil Türkçe, uygulama, ücretsiz.
2. İlk derleme (bilgisayarda, proje klasöründe):
   `git pull` → `npx eas-cli build --platform android --profile production`
   (İlk seferde EAS "Generate a new Android Keystore?" sorar → **Y**. Anahtar EAS'ta saklanır.)
3. Çıkan `.aab` dosyasını indir → Play Console → Test → Kapalı test → Yeni sürüm → yükle.
   İlk yükleme elle yapılmalı; sonraki sürümler `npx eas-cli submit --platform android` ile gönderilebilir (servis hesabı JSON gerekir).
4. Uygulama içi ürün: Para kazanma → Ürünler → Uygulama içi ürünler → Ürün kimliği **com.imhollyy.mesaipusulasi.pro**, 200 ₺. (Ürün sekmesi ilk .aab yüklendikten sonra açılır; ödeme profili gerekir.)
5. Uygulama içeriği formları: gizlilik politikası `https://imhollyy.github.io/vardiyam/gizlilik.html`, Reklam içerir: Evet, Reklam kimliği: Evet (reklam), hedef kitle 18+, Veri güvenliği: konum (yaklaşık), cihaz kimlikleri, uygulama etkileşimi → Google AdMob ile paylaşılır; satın alma geçmişi. Uygulama verisi cihazda kalır.
6. AdMob (herkese açık yayından önce): Android uygulaması ekle → ödüllü birim oluştur →
   `npx eas-cli env:create --environment production --name ADMOB_ANDROID_APP_ID --value ca-app-pub-...~...`
   `npx eas-cli env:create --environment production --name ADMOB_ANDROID_REWARDED_ID --value ca-app-pub-.../...`
   Tanımlanmazsa derleme yine çıkar; Android'de ödüllü reklam yüklenmez ve Analiz o oturum ücretsiz açılır.
7. Kişisel geliştirici hesabıysa üretime geçmeden önce kapalı testte en az 12 test kullanıcısı 14 gün boyunca katılmış olmalı.
