import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import { useUpdateLocation } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { toast } from '@/components/ui/Toast';

export type LocationAvailability = 'granted' | 'denied' | 'blocked' | 'undetermined' | 'services_off';

/** Current permission state without prompting. */
export async function locationAvailability(): Promise<LocationAvailability> {
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) return 'granted';
  if (permission.status === 'undetermined') return 'undetermined';
  return permission.canAskAgain ? 'denied' : 'blocked';
}

/**
 * Asks for "while using the app" permission only, and only after the user tapped a button on the
 * explanation screen. Background location is never requested.
 */
export async function requestLocationPermission(): Promise<LocationAvailability> {
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';
  const result = await Location.requestForegroundPermissionsAsync();
  if (result.granted) return 'granted';
  return result.canAskAgain ? 'denied' : 'blocked';
}

export function openSystemSettings() {
  void Linking.openSettings();
}

/** One position fix: a fresh recent fix if available, otherwise a new reading (balanced accuracy). */
export async function currentPosition() {
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000, requiredAccuracy: 500 });
  const fix = recent ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return {
    latitude: fix.coords.latitude,
    longitude: fix.coords.longitude,
    accuracy: fix.coords.accuracy ?? undefined,
  };
}

const FOREGROUND_INTERVAL_MS = 5 * 60_000;
const MIN_GAP_MS = 60_000;

/**
 * Foreground-only location policy:
 *  - when the app opens or returns to the foreground,
 *  - every 5 minutes while it stays open,
 *  - never in the background, never without permission, never while sharing is paused.
 */
export function useLocationSync(enabled: boolean) {
  const update = useUpdateLocation();
  const lastSent = useRef(0);
  const mutate = update.mutateAsync;

  const sync = useCallback(
    async (force = false) => {
      if (!enabled) return;
      if (!force && Date.now() - lastSent.current < MIN_GAP_MS) return;
      if ((await locationAvailability()) !== 'granted') return;
      try {
        const position = await currentPosition();
        lastSent.current = Date.now();
        await mutate(position);
      } catch {
        // No fix right now (indoors, airplane mode): Nearby keeps the last shared position.
      }
    },
    [enabled, mutate],
  );

  useEffect(() => {
    if (!enabled) return;
    void sync(true);
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void sync();
    }, FOREGROUND_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void sync());
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [enabled, sync]);

  return { refresh: () => sync(true), pending: update.isPending };
}

/**
 * The "turn on location" action used by Nearby and Settings: asks for while-in-use permission
 * (only because the user tapped a button), takes one fix and shares it.
 */
export function useEnableLocation() {
  const update = useUpdateLocation();
  const mutate = update.mutateAsync;
  const [state, setState] = useState<LocationAvailability | null>(null);
  const [busy, setBusy] = useState(false);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const result = await requestLocationPermission();
      setState(result);
      if (result !== 'granted') return false;
      await mutate(await currentPosition());
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }, [mutate]);

  return { enable, busy, state };
}

/** Current permission state, re-checked whenever the app comes back to the foreground. */
export function useLocationAvailability() {
  const [state, setState] = useState<LocationAvailability | null>(null);
  useEffect(() => {
    const check = () => void locationAvailability().then(setState).catch(() => undefined);
    check();
    const sub = AppState.addEventListener('change', (next) => next === 'active' && check());
    return () => sub.remove();
  }, []);
  return state;
}
