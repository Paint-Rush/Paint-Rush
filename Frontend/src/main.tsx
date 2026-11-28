import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import UiFeedback from './components/UiFeedback';
import './styles/styles.css';
import './styles/art-direction.css';
import './styles/modern-ui.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UiFeedback />
    <App />
  </StrictMode>,
);
