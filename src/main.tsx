import * as cloud from './cloud';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AccountScreen } from './components/AccountScreen';
import { connectCloud, downloadCloudLibrary, readCloudSession, saveCloudSession } from './utils/cloudSync';
import { getAllPlaylists, getAllTracks } from './utils/db';
import './index.css';

const root = createRoot(document.getElementById('root')!);
const accounts = window.syroDesktop;

import {CloudApp} from "./CloudApp";
if (accounts) {
  void accounts.accountName().then((name) => {
    const mode = sessionStorage.getItem('localMode');
    if (cloud.client && (mode === 'cloud' || (!name && !mode))) {
      root.render(<CloudApp/>);
      return;
    }
    root.render(name ? <App accountName={name} onSignOut={accounts.signOut} /> : <AccountScreen accounts={accounts} />);
  }).catch(() => root.render(<p role="alert" className="p-6">Could not open the account screen.</p>));
} else if (cloud.client) {
  root.render(<CloudApp/>);
} else if (window.location.pathname.startsWith('/iphone/')) {
  root.render(<App iphone />);
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/iphone/sw.js').catch(console.warn);
  }
} else if (window.location.pathname === '/mobile') {
  const renderMobile = () => {
    const session = readCloudSession();
    root.render(session ? (
      <App accountName={session.name} onSignOut={() => {
        saveCloudSession(null);
        renderMobile();
      }} />
    ) : (
      <AccountScreen
        intro="Sign in with the Windows account you linked to your SYRO cloud library."
        accounts={{ signIn: async (name, password) => {
          try {
            const linked = await connectCloud(window.location.origin, name, password);
            const [tracks, playlists] = await Promise.all([getAllTracks(), getAllPlaylists()]);
            if (tracks.length === 0 && playlists.length === 0) {
              root.render(<p role="status" className="p-6">Downloading your library...</p>);
              try {
                await downloadCloudLibrary(linked, (status) => root.render(<p role="status" className="p-6">{status}</p>));
              } catch (error) {
                saveCloudSession(linked);
                renderMobile();
                return null;
              }
            }
            saveCloudSession(linked);
            renderMobile();
            return null;
          } catch (error) {
            return error instanceof Error ? error.message : 'Could not sign in.';
          }
        }}}
      />
    ));
  };
  renderMobile();
} else {
  root.render(<App />);
}
