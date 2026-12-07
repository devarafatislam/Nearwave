import { create } from 'zustand';
import type { NearbyFilters, PrivacySettings } from '@/api/types';
import type { GridDensity } from '@/components/people/ProfileCard';

export const RADIUS_OPTIONS = [1, 5, 10, 25, 50] as const;

export const DEFAULT_FILTERS: NearbyFilters = {
  radiusKm: 10,
  sort: 'distance',
  online: false,
  recent: false,
  ageMin: 18,
  ageMax: 99,
  interest: null,
  following: false,
  lookingFor: [],
  positions: [],
  bodyTypes: [],
  genderIdentities: [],
  orientations: [],
  relationshipStatuses: [],
  heightMin: null,
  heightMax: null,
  weightMin: null,
  weightMax: null,
};

/** The quick views across the top of Nearby. Each one is a preset on top of the chosen filters. */
export type NearbyTab = 'nearby' | 'online' | 'new' | 'following';

export const NEARBY_TABS: { value: NearbyTab; label: string }[] = [
  { value: 'nearby', label: 'Nearby' },
  { value: 'online', label: 'Online' },
  { value: 'new', label: 'New' },
  { value: 'following', label: 'Following' },
];

export function filtersForTab(filters: NearbyFilters, tab: NearbyTab): NearbyFilters {
  switch (tab) {
    case 'online':
      return { ...filters, online: true };
    case 'new':
      return { ...filters, sort: 'new' };
    case 'following':
      return { ...filters, following: true };
    default:
      return filters;
  }
}

interface FiltersState {
  filters: NearbyFilters;
  tab: NearbyTab;
  density: GridDensity;
  /** Whether the saved radius and age range have been loaded from the account once. */
  hydrated: boolean;
  set: (patch: Partial<NearbyFilters>) => void;
  reset: () => void;
  setTab: (tab: NearbyTab) => void;
  setDensity: (density: GridDensity) => void;
  hydrate: (saved: Pick<PrivacySettings, 'radiusKm' | 'ageMin' | 'ageMax'>) => void;
}

export const useFilters = create<FiltersState>((set) => ({
  filters: DEFAULT_FILTERS,
  tab: 'nearby',
  density: 'dense',
  hydrated: false,
  set: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  reset: () => set({ filters: DEFAULT_FILTERS }),
  setTab: (tab) => set({ tab }),
  setDensity: (density) => set({ density }),
  hydrate: (saved) =>
    set((s) =>
      s.hydrated
        ? s
        : {
            hydrated: true,
            filters: {
              ...s.filters,
              radiusKm: (RADIUS_OPTIONS as readonly number[]).includes(saved.radiusKm) ? saved.radiusKm : s.filters.radiusKm,
              ageMin: saved.ageMin,
              ageMax: saved.ageMax,
            },
          },
    ),
}));

/** Advanced (profile detail) filters in use: these may become a premium feature later. */
export function advancedFilterCount(f: NearbyFilters) {
  return [
    f.lookingFor.length > 0,
    f.positions.length > 0,
    f.bodyTypes.length > 0,
    f.genderIdentities.length > 0,
    f.orientations.length > 0,
    f.relationshipStatuses.length > 0,
    f.heightMin !== null || f.heightMax !== null,
    f.weightMin !== null || f.weightMax !== null,
  ].filter(Boolean).length;
}

/** Number of filters that differ from the defaults (shown on the filter button). */
export function activeFilterCount(f: NearbyFilters) {
  return (
    [
      f.radiusKm !== DEFAULT_FILTERS.radiusKm,
      f.sort !== DEFAULT_FILTERS.sort,
      f.online,
      f.recent,
      f.ageMin !== DEFAULT_FILTERS.ageMin || f.ageMax !== DEFAULT_FILTERS.ageMax,
      f.interest !== null,
    ].filter(Boolean).length + advancedFilterCount(f)
  );
}
