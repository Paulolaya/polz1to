import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {isNativeAndroid} from './utils/nativeAndroid';

if (isNativeAndroid() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      void reg.unregister();
    }
  }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(<App />);
