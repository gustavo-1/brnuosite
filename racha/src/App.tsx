import { Spinner } from './components/Feedback';
import { SetupScreen } from './components/SetupScreen';
import { ToastProvider } from './components/Toasts';
import { UserContext, useAuthState } from './data/hooks';
import { HomePage } from './pages/HomePage';
import { TripPage } from './pages/trip/TripPage';
import { useRoute } from './router';

export function App() {
  const authState = useAuthState();
  const route = useRoute();

  if (authState.status === 'loading') return <Spinner label="Entrando…" />;
  if (authState.status === 'error') return <SetupScreen error={authState.error} onRetry={authState.retry} />;

  const { user } = authState;
  return (
    <UserContext.Provider value={user}>
      <ToastProvider>
        {route.name === 'trip' ? (
          <TripPage key={`${route.tripId}:${user.uid}`} tripId={route.tripId} />
        ) : (
          <HomePage />
        )}
      </ToastProvider>
    </UserContext.Provider>
  );
}
