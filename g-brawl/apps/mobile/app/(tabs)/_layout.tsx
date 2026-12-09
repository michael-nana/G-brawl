import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AnimatedTabBar } from '@/src/components/AnimatedTabBar';
import type { ColorValue } from 'react-native';
import { TabSwipeProvider } from '@/components/TabSwipeArea';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

function icon(on: IconName, off: IconName) {
  return function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <MaterialCommunityIcons name={focused ? on : off} size={25} color={typeof color === 'string' ? color : '#777777'} />;
  };
}

export default function TabLayout() {
  return (
    <TabSwipeProvider>
      <Tabs tabBar={(props) => <AnimatedTabBar {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon('home', 'home-outline') }} />
        <Tabs.Screen name="leaderboard" options={{ title: 'Classement', tabBarIcon: icon('trophy', 'trophy-outline') }} />
        <Tabs.Screen name="grades" options={{ title: 'Grades', tabBarIcon: icon('star', 'star-outline') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('account', 'account-outline') }} />
        <Tabs.Screen name="games" options={{ href: null }} />
      </Tabs>
    </TabSwipeProvider>
  );
}
