export const useNeonMidReads = process.env.NEXT_PUBLIC_NEON_MID_READS === '1';
export const useNeonActivityReads = process.env.NEXT_PUBLIC_NEON_ACTIVITY_READS === '1';
export const useNeonActivityEvents = process.env.NEXT_PUBLIC_NEON_ACTIVITY_EVENTS === '1';
export const useNeonAccountsShadow = process.env.NEXT_PUBLIC_NEON_ACCOUNTS_SHADOW === '1';
export const useNeonActivityHybrid = process.env.NEXT_PUBLIC_NEON_ACTIVITY_HYBRID === '1';
export const useNeonLoginHistory = useNeonActivityReads || process.env.NEXT_PUBLIC_NEON_LOGIN_HISTORY === '1';
export const strictNeonLoginHistory = useNeonLoginHistory && process.env.NEXT_PUBLIC_NEON_LOGIN_STRICT === '1';
