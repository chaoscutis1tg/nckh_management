import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../lib/queryClient.js';
import { ErrorBoundary, ToastContainer } from '../components/index.js';
import { useAuthStore } from '../stores/auth.store.js';
import { authApi } from '../features/auth/api/auth.api.js';

let initialAuthBootPromise = null;

function AuthBootstrap({ children }) {
  const { setSession, setInitialized } = useAuthStore();

  useEffect(() => {
    let mounted = true;
    if (!initialAuthBootPromise) {
      initialAuthBootPromise = authApi.getMe();
    }
    initialAuthBootPromise
      .then((res) => {
        if (mounted && res?.data) {
          setSession(res.data);
        }
      })
      .catch(() => {
        if (mounted) {
          setInitialized();
        }
      });
    return () => {
      mounted = false;
    };
  }, [setSession, setInitialized]);

  return children;
}

export function AppProviders({ children }) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap>
          {children}
          <ToastContainer />
        </AuthBootstrap>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
