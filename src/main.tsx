import { appleMobile } from './audio/appleMobile';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

if (import.meta.env.PROD && !window.syroDesktop &&
    (['/mobile', '/mobile/', '/iphone'].includes(location.pathname) ||
      (appleMobile && location.pathname === '/'))) {
  location.replace('/iphone/' + location.search + location.hash);
} else {
  createRoot(document.getElementById('root')!).render(<App />);
  if (location.pathname.startsWith('/iphone/') && import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/iphone/sw.js').catch(console.warn);
  }
}
