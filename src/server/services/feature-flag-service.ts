/* eslint-disable @typescript-eslint/no-unused-vars */
// Feature locks were removed: every signed-in user can use every feature.
// These helpers are kept (always allowing) so existing API routes keep working unchanged.

type FeatureFlagResult = {
  allowed: boolean;
  reason?: 'disabled' | 'plan';
  message?: string;
};

export type FeatureFlagCheck = {
  key: string;
  label: string;
  fallbackKey?: string;
};

export async function checkFeatureFlag(_userId: string, _key: string, _fallbackKey?: string): Promise<FeatureFlagResult> {
  return { allowed: true };
}

export async function getFirstFeatureFlagDenial(_userId: string, _checks: FeatureFlagCheck[]): Promise<{ key: string; error: string } | null> {
  return null;
}

export async function getFeatureFlagDenial(_userId: string, _key: string, _label: string, _fallbackKey?: string): Promise<string | null> {
  return null;
}
