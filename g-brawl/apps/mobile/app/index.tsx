import { Redirect } from 'expo-router';
import { useSession } from '@/src/session/session';

export default function IndexRoute() {
  const { token } = useSession();
  return <Redirect href={token ? '/(tabs)' : '/auth/login'} />;
}

