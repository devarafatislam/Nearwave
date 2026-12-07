import { z } from 'zod';
import { BodyType, GenderIdentity, LookingFor, Orientation, Position, RelationshipStatus } from '../generated/prisma/client.js';

/**
 * The optional "about me" details of a profile (identity, body, what someone is looking for).
 * Members choose what to fill in; nothing here is required and empty fields are never shown.
 */
export const profileDetailsShape = {
  genderIdentity: z.enum(GenderIdentity).nullable().optional(),
  orientation: z.enum(Orientation).nullable().optional(),
  position: z.enum(Position).nullable().optional(),
  bodyType: z.enum(BodyType).nullable().optional(),
  relationshipStatus: z.enum(RelationshipStatus).nullable().optional(),
  lookingFor: z
    .array(z.enum(LookingFor))
    .max(Object.keys(LookingFor).length)
    .transform((values) => [...new Set(values)])
    .optional(),
  heightCm: z.number().int().min(120, 'Height must be at least 120 cm').max(230, 'Height must be at most 230 cm').nullable().optional(),
  weightKg: z.number().int().min(35, 'Weight must be at least 35 kg').max(250, 'Weight must be at most 250 kg').nullable().optional(),
};

export const profileDetailsSchema = z.strictObject(profileDetailsShape);
export type ProfileDetailsInput = z.infer<typeof profileDetailsSchema>;

export interface ProfileDetails {
  genderIdentity: GenderIdentity | null;
  orientation: Orientation | null;
  position: Position | null;
  bodyType: BodyType | null;
  relationshipStatus: RelationshipStatus | null;
  lookingFor: LookingFor[];
  heightCm: number | null;
  weightKg: number | null;
}

/** Prisma `select` for the details columns of user_profiles. */
export const profileDetailsSelect = {
  genderIdentity: true,
  orientation: true,
  position: true,
  bodyType: true,
  relationshipStatus: true,
  lookingFor: true,
  heightCm: true,
  weightKg: true,
} as const;

export function toProfileDetails(row: ProfileDetails | null | undefined): ProfileDetails {
  return {
    genderIdentity: row?.genderIdentity ?? null,
    orientation: row?.orientation ?? null,
    position: row?.position ?? null,
    bodyType: row?.bodyType ?? null,
    relationshipStatus: row?.relationshipStatus ?? null,
    lookingFor: row?.lookingFor ?? [],
    heightCm: row?.heightCm ?? null,
    weightKg: row?.weightKg ?? null,
  };
}

/** Comma-separated query values (`?lookingFor=DATES,FRIENDS`) parsed into a validated enum list. */
export function enumListParam<T extends Record<string, string>>(values: T) {
  return z
    .string()
    .trim()
    .max(200)
    .transform((raw) => raw.split(',').map((v) => v.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).max(Object.keys(values).length));
}
