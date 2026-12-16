import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from './components/Toast';
import { Login } from './features/auth/Login';
import { useSessione } from './features/auth/useSessione';
import { Scaffale } from './features/shelves/Scaffale';
import { supabase } from './lib/supabase';
import { Button } from './components/Button';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 } },
});

function Contenuto() {
  const { sessione, profilo, pronto } = useSessione();
  if (!pronto) return <div className="login muted">Caricamento…</div>;
  if (!sessione) return <Login />;
  if (!profilo)
    return (
      <main className="login">
        <div className="card stack">
          <p>Profilo utente non trovato. Chiedi all’amministratore di assegnarti un ruolo.</p>
          <Button onClick={() => void supabase.auth.signOut()}>Esci</Button>
        </div>
      </main>
    );
  return <Scaffale key={profilo.id} profilo={profilo} />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <Contenuto />
      </ToastProvider>
    </QueryClientProvider>
  );
}
