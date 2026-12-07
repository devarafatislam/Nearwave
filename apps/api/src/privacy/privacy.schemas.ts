import { z } from 'zod';
import { RADIUS_OPTIONS_KM } from '../common/geo.js';

export const radiusSchema = z.coerce
  .number()
  .int()
  .refine((value) => (RADIUS_OPTIONS_KM as readonly number[]).includes(value), {
    message: `Radius must be one of ${RADIUS_OPTIONS_KM.join(', ')} km`,
  });

export const updatePrivacySchema = z
  .strictObject({
    discoverable: z.boolean(),
    showDistance: z.boolean(),
    showOnlineStatus: z.boolean(),
    showAge: z.boolean(),
    showReadReceipts: z.boolean(),
    shareVisits: z.boolean(),
    whoCanMessage: z.enum(['EVERYONE', 'VERIFIED_ONLY', 'NOBODY']),
    radiusKm: radiusSchema,
    ageMin: z.number().int().min(18).max(99),
    ageMax: z.number().int().min(18).max(99),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
export type UpdatePrivacyInput = z.infer<typeof updatePrivacySchema>;
