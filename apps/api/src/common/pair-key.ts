/** Order-independent key for a pair of users: one conversation per pair is enforced on it. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}
