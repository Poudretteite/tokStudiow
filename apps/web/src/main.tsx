import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/source-sans-3/700.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import App from './App';
import { UnsavedChangesGuard } from './components/UnsavedChangesGuard';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: { retry: false, refetchOnWindowFocus: false },
    },
});

/**
 * Router z danymi (data router) – potrzebny do useBlocker w UnsavedChangesGuard, który pilnuje
 * niezapisanych zmian (wpisywane oceny, lista obecności). Trasy aplikacji są dalej w <Routes> w App.
 */
const router = createBrowserRouter([
    {
        path: '*',
        element: (
            <AuthProvider>
                <UnsavedChangesGuard>
                    <App />
                </UnsavedChangesGuard>
            </AuthProvider>
        ),
    },
]);

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>
    </StrictMode>,
);