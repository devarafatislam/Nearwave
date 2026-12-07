import type { BodyType, GenderIdentity, LookingFor, Orientation, Position, ProfileDetails, RelationshipStatus } from '@/api/types';

/** Labels for the optional profile details. Values mirror the API enums. */
export const GENDER_LABELS: Record<GenderIdentity, string> = {
  MAN: 'Man',
  WOMAN: 'Woman',
  TRANS_MAN: 'Trans man',
  TRANS_WOMAN: 'Trans woman',
  NON_BINARY: 'Non-binary',
  GENDERQUEER: 'Genderqueer',
  GENDERFLUID: 'Genderfluid',
  AGENDER: 'Agender',
  OTHER: 'Another identity',
};

export const ORIENTATION_LABELS: Record<Orientation, string> = {
  GAY: 'Gay',
  LESBIAN: 'Lesbian',
  BISEXUAL: 'Bisexual',
  PANSEXUAL: 'Pansexual',
  QUEER: 'Queer',
  ASEXUAL: 'Asexual',
  QUESTIONING: 'Questioning',
  OTHER: 'Another orientation',
};

export const POSITION_LABELS: Record<Position, string> = {
  TOP: 'Top',
  VERS_TOP: 'Vers top',
  VERSATILE: 'Versatile',
  VERS_BOTTOM: 'Vers bottom',
  BOTTOM: 'Bottom',
  SIDE: 'Side',
};

export const BODY_LABELS: Record<BodyType, string> = {
  SLIM: 'Slim',
  AVERAGE: 'Average',
  ATHLETIC: 'Athletic',
  MUSCULAR: 'Muscular',
  STOCKY: 'Stocky',
  LARGE: 'Large',
};

export const RELATIONSHIP_LABELS: Record<RelationshipStatus, string> = {
  SINGLE: 'Single',
  DATING: 'Dating',
  PARTNERED: 'Partnered',
  MARRIED: 'Married',
  OPEN: 'Open relationship',
  COMPLICATED: 'It’s complicated',
};

export const LOOKING_FOR: Record<LookingFor, { label: string; emoji: string }> = {
  CHAT: { label: 'Chat', emoji: '💬' },
  FRIENDS: { label: 'Friends', emoji: '🤝' },
  DATES: { label: 'Dates', emoji: '🌹' },
  RELATIONSHIP: { label: 'Relationship', emoji: '💞' },
  NETWORKING: { label: 'Networking', emoji: '💼' },
  MEET_NOW: { label: 'Meet now', emoji: '⚡' },
};

export const EMPTY_DETAILS: ProfileDetails = {
  genderIdentity: null,
  orientation: null,
  position: null,
  bodyType: null,
  relationshipStatus: null,
  lookingFor: [],
  heightCm: null,
  weightKg: null,
};

export const HEIGHT_RANGE = { min: 120, max: 230 } as const;
export const WEIGHT_RANGE = { min: 35, max: 250 } as const;

/** `{ value, label }` options from a label map, in declaration order. */
export function optionsOf<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

/** Identity facts in a stable order, for chips: "Gay", "Man", "Versatile", "180 cm", "75 kg", … */
export function identityFacts(d: ProfileDetails): string[] {
  return [
    d.orientation ? ORIENTATION_LABELS[d.orientation] : null,
    d.genderIdentity ? GENDER_LABELS[d.genderIdentity] : null,
    d.position ? POSITION_LABELS[d.position] : null,
    d.heightCm ? `${d.heightCm} cm` : null,
    d.weightKg ? `${d.weightKg} kg` : null,
    d.bodyType ? BODY_LABELS[d.bodyType] : null,
    d.relationshipStatus ? RELATIONSHIP_LABELS[d.relationshipStatus] : null,
  ].filter((fact): fact is string => fact !== null);
}
