import { ScrollView, StyleSheet, Text } from 'react-native';
import { BackendStatusCard } from '../components/BackendStatusCard';
import { useBackendHealth } from '../hooks/useBackendHealth';

// Home screen.
// Phase 1: proves the app can reach the backend.
// Phase 5 adds recipe entry and the list of previously submitted recipes.
export default function HomeScreen() {
  const { status, health, error, refresh } = useBackendHealth();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Find the best store for your recipe</Text>
      <Text style={styles.subtitle}>
        Recipe entry arrives in a later phase. For now, this screen confirms that the app can
        talk to the backend.
      </Text>

      <BackendStatusCard status={status} health={health} error={error} onRetry={refresh} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 20 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#4b5563', marginBottom: 20 },
});
