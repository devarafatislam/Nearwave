import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/stores/auth';
import { signOut, useMe } from '@/api/hooks';
import { destinationFor } from '@/features/gate';
import { BrandMark, EmptyState } from '@/components/ui';
import { CloudOff } from 'lucide-react-native';
import { colors } from '@/theme/tokens';
import { errorMessage } from '@/api/client';

/** Entry point: sends every user to the right place for their account state. */
export default function Index() {
  const status = useAuth((s) => s.status);
  const me = useMe(status === 'signedIn');
  const qc = useQueryClient();

  if (status === 'signedOut') return <Redirect href="/welcome" />;
  if (me.isError) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon={<CloudOff size={34} color={colors.text} />}
          title="Can't reach Nearwave"
          message={errorMessage(me.error)}
          actionLabel="Try again"
          onAction={() => void me.refetch()}
          secondaryLabel="Sign out"
          onSecondary={() => void signOut(qc)}
        />
      </View>
    );
  }
  const destination = destinationFor(me.data);
  if (destination) return <Redirect href={destination} />;
  return (
    <View style={styles.center}>
      <BrandMark size={72} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
