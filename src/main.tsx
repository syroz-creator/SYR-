import { createRoot } from 'react-dom/client';
import App from './App';
import { AccountScreen } from './components/AccountScreen';
import './index.css';

const root = createRoot(document.getElementById('root')!);
const accounts = window.syroDesktop;

if (accounts) {
  void accounts.accountName().then((name) => {
    root.render(name ? <App accountName={name} onSignOut={accounts.signOut} /> : <AccountScreen accounts={accounts} />);
  }).catch(() => root.render(<p role="alert" className="p-6">Could not open the account screen.</p>));
} else if (window.location.pathname.startsWith('/iphone/')) {
  root.render(<App iphone />);
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/iphone/sw.js').catch(console.warn);
  }
} else {
  root.render(<App />);
}
