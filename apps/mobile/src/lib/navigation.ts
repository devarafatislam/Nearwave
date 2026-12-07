import { router, type Href } from 'expo-router';

/**
 * Goes back when there is a screen to return to. Otherwise (a reloaded browser tab, a link opened
 * straight onto this screen) it replaces this screen with `fallback`, so the button still leaves.
 */
export function goBack(fallback: Href = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
