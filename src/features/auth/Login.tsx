import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { messaggioErrore } from '../../lib/errors';
import { emailDaCellulare } from '../../lib/format';
import { configurato, supabase } from '../../lib/supabase';

export function Login() {
  const [utente, setUtente] = useState('');
  const [password, setPassword] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);

  async function entra(e: FormEvent) {
    e.preventDefault();
    setErrore('');
    setAttesa(true);
    const { error } = await supabase.auth.signInWithPassword({ email: emailDaCellulare(utente), password });
    setAttesa(false);
    if (error) setErrore(messaggioErrore(error));
  }

  return (
    <main className="login">
      <form className="card stack" onSubmit={entra}>
        <div className="brand">
          <div className="logo" aria-hidden="true">
            <span />
          </div>
          <h1>Scaffale campioni</h1>
        </div>
        {!configurato && (
          <div className="notice errore">
            Manca la configurazione: compila VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY in .env.local.
          </div>
        )}
        <TextInput
          label="Cellulare"
          type="text"
          inputMode="tel"
          autoComplete="username"
          required
          value={utente}
          onChange={(e) => setUtente(e.target.value)}
        />
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {errore && (
          <div className="notice errore" role="alert">
            {errore}
          </div>
        )}
        <Button type="submit" variante="primary" disabled={attesa}>
          {attesa ? 'Accesso…' : 'Accedi'}
        </Button>
        <p className="muted small" style={{ margin: 0 }}>
          Gli utenti li crea l’amministratore.
        </p>
      </form>
    </main>
  );
}
