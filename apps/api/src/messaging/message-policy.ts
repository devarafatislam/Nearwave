import type { MessagePolicy } from '../generated/prisma/enums.js';

/** Whether a member with `policy` ("who can message me") accepts a new conversation from someone. */
export function policyAllowsNewChat(policy: MessagePolicy, starterVerified: boolean): boolean {
  switch (policy) {
    case 'EVERYONE':
      return true;
    case 'VERIFIED_ONLY':
      return starterVerified;
    case 'NOBODY':
      return false;
  }
}
