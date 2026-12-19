import { useState } from 'react';
import { SyroLogo } from './SyroLogo';

export interface DesktopAccounts {
  platform: string;
  accountName: () => Promise<string | null>;
  createAccount: (name: string, password: string) => Promise<string | null>;
  signIn: (name: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  verifyPassword: (password: string) => Promise<boolean>;
}

declare global {
  interface Window {
    syroDesktop?: DesktopAccounts;
  }
}

interface AccountScreenProps {
  accounts: Pick<DesktopAccounts, 'signIn'> & Partial<Pick<DesktopAccounts, 'createAccount'>>;
  intro?: string;
}

export function AccountScreen({ accounts, intro = 'Your music and playlists are saved to your account on this device.' }: AccountScreenProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <main className="relative grid min-h-screen place-items-center bg-[#090a0d] px-6 pb-6 pt-20 text-white">
      <div aria-hidden="true" className="syro-desktop-titlebar absolute top-0 h-14" data-platform={window.syroDesktop?.platform} />
      <div className="w-full max-w-sm space-y-6 rounded-3xl border border-white/10 bg-[#181818] p-8">
        <SyroLogo size="lg" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{creating ? 'Create an account' : 'Sign in to SYRØ'}</h1>
          <p className="text-sm text-zinc-400">{intro}</p>
        </div>
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setError(null);
          setBusy(true);
          try {
            setError(await (creating && accounts.createAccount ? accounts.createAccount(name, password) : accounts.signIn(name, password)));
          } catch {
            setError('Could not open your account. Try again.');
          } finally {
            setBusy(false);
          }
        }}>
          <label className="block space-y-1 text-sm">
            <span>Username</span>
            <input required maxLength={32} autoComplete="username" autoFocus value={name}
              onChange={(event) => setName(event.target.value)}
              className="block w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5" />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Password</span>
            <input required type="password" minLength={8} maxLength={128}
              autoComplete={creating ? 'new-password' : 'current-password'} value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="block w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5" />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-[#1ed760] px-4 py-2.5 font-semibold text-black disabled:opacity-50">
            {creating ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {accounts.createAccount && <button type="button" disabled={busy} onClick={() => {
          setCreating(!creating);
          setPassword('');
          setError(null);
        }} className="text-sm font-semibold text-white/80 hover:text-white">
          {creating ? 'Back to sign in' : 'Create an account'}
        </button>}
      </div>
    {window.syroDesktop && import.meta.env.VITE_SUPABASE_URL && <button className="text-emerald-400" onClick={()=>{sessionStorage.setItem('localMode','cloud');location.reload()}}>Back to SYRO Cloud</button>}
    </main>
  );
}
