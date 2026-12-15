export const AD_FALLBACK_MESSAGE = "Şu an reklam yüklenemedi. Bu seferlik Analiz'i açtık.";

export type RewardedHandle = { show: () => Promise<'earned' | 'dismissed'> };

export type RewardedAdapter = {
  /** Consent (UMP) + tracking prompt; resolves whether only non-personalized ads may be requested. */
  prepare: () => Promise<{ nonPersonalized: boolean }>;
  load: (options: { nonPersonalized: boolean }) => Promise<RewardedHandle>;
};

export type RewardedOutcome =
  | { status: 'earned' }
  | { status: 'dismissed' }
  | { status: 'fallback'; message: string };

export async function runRewardedFlow(adapter: RewardedAdapter, maxAttempts = 2): Promise<RewardedOutcome> {
  try {
    const { nonPersonalized } = await adapter.prepare();
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let handle: RewardedHandle;
      try {
        handle = await adapter.load({ nonPersonalized });
      } catch {
        continue;
      }
      const result = await handle.show();
      return { status: result };
    }
  } catch {
    // consent/show failures fall through: offline users must never stay locked out.
  }
  return { status: 'fallback', message: AD_FALLBACK_MESSAGE };
}
