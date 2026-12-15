# TUR-8 — Pro (tek seferlik IAP) + ödüllü reklamla Analiz kilidi

**Branch:** `feat/tur-8-pro` (base: `main` 217d1fa) · **Risk:** R2 (IAP/entitlement) · **Kapsam:** yalnız iOS.

## Davranış
- Analiz: yıllık özet (InkCard) açık; altındaki her şey `isAnalysisUnlocked = isPro || sessionUnlocked` değilse tek `LockedAnalysisCard` ile değiştirilir (kilitli bölümler hiç render edilmez).
- `sessionUnlocked` yalnız React state; uygulama kapanınca kilit döner.
- Pro: `app_metadata.pro_unlocked='1'` yalnız önbellek; her açılışta `getAvailablePurchases` ile uzlaştırılır (bulundu→1, başarılı+yok→sil, hata→dokunma).
- Reklam yüklenemezse (2 deneme / onay hatası) kullanıcı kilitli kalmaz: mesaj + oturum kilidi açılır.
- Expo Go (`storeClient` + `__DEV__`): sahte sağlayıcı; native modüller require edilmez.

## Dosyalar
`src/features/premium/{premium,rewardedAd,nativeAds,storeAdapter}.ts`, `PremiumProvider.tsx`, `LockedAnalysisCard.tsx`; `src/data/appPreferencesRepository.ts` (pro_unlocked); `app/_layout.tsx`, `app/(tabs)/analysis.tsx`, `app/(tabs)/settings.tsx`; `app.config.ts`, `app.json`, `eas.json`, `package.json`; `tests/features/premium.test.mjs`.

## Bilinen sınırlar
- `pro_unlocked` önbelleği yedek dosyasıyla taşınabilir; ilk başarılı StoreKit sorgusunda düzeltilir (çevrimdışı restore penceresi kalan risk).
- Gerçek IAP/reklam cihazda test edilmedi (development build + sandbox gerekir).
