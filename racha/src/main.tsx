import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Spinner } from './components/Feedback';
import { SetupScreen } from './components/SetupScreen';
import { initFirebase } from './firebase';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<Spinner />);

initFirebase()
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((error: unknown) => {
    console.error(error);
    root.render(<SetupScreen error={error} />);
  });

// Guarda o app no aparelho para abrir sem internet (só no build de produção).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
      console.warn('Service worker não registrado', error);
    });
  });
}
