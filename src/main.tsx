import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
if (location.pathname.startsWith('/iphone/') && import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/iphone/sw.js').catch(console.warn);
}
