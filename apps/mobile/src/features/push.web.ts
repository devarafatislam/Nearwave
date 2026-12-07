/**
 * Web build: there is no push (the live socket and the notifications inbox cover it), so
 * expo-notifications is never loaded in the browser. Same exports as push.ts.
 */
export async function registerForPush(_options: { prompt?: boolean } = {}): Promise<void> {}

export function useNotificationRouting(_enabled: boolean): void {}
