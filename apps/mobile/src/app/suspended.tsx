import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react-native';
import { Screen, EmptyState } from '@/components/ui';
import { DeleteAccountSheet } from '@/components/account/DeleteAccountSheet';
import { signOut, useMe } from '@/api/hooks';
import { destinationFor } from '@/features/gate';
import { colors } from '@/theme/tokens';

/**
 * Where suspended, banned and under-18 accounts land. The rest of the app is closed to them (the
 * API agrees), but deleting the account and all its data always stays possible from here.
 */
export default function Suspended() {
  const qc = useQueryClient();
  const me = useMe();
  const [deleting, setDeleting] = useState(false);
  const banned = me.data?.status === 'BANNED';
  const untilIso = me.data?.status === 'SUSPENDED' ? me.data.suspendedUntil : null;
  const until = untilIso ? new Date(untilIso) : null;
  const { refetch } = me;

  // A temporary suspension ends by itself: check again when it should be over (the server
  // reactivates the account on that request), at most every 6 hours while the screen is open.
  useEffect(() => {
    if (!untilIso) return;
    const wait = Math.min(Math.max(new Date(untilIso).getTime() - Date.now(), 0) + 2_000, 6 * 3600_000);
    const t = setTimeout(() => void refetch(), wait);
    return () => clearTimeout(t);
  }, [untilIso, refetch]);

  if (me.data?.status === 'ACTIVE') return <Redirect href={destinationFor(me.data) ?? '/'} />;

  return (
    <Screen contentStyle={{ justifyContent: 'center' }}>
      <EmptyState
        icon={<ShieldAlert size={34} color={colors.warning} />}
        title={banned ? 'Account banned' : until ? 'Account suspended' : 'Account unavailable'}
        message={
          // An under-18 date of birth is never accepted as the account's age, so age stays null.
          me.data && me.data.age === null && !banned
            ? 'Nearwave is only for adults aged 18 and over, so this account can’t be used. You can delete it and all of its data.'
            : banned
              ? 'This account has been permanently banned for breaking our community guidelines. You can still delete it and all of its data.'
              : until
                ? `This account is suspended after a review of our community guidelines, until ${until.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. It will work again after that. You can also delete it and all of its data.`
                : 'This account has been suspended after a review of our community guidelines. You can still delete it and all of its data.'
        }
        actionLabel="Delete my account"
        onAction={() => setDeleting(true)}
        secondaryLabel="Sign out"
        onSecondary={() => void signOut(qc)}
      />
      <DeleteAccountSheet visible={deleting} onClose={() => setDeleting(false)} />
    </Screen>
  );
}
