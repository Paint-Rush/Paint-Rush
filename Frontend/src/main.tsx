import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import UiFeedback from './components/UiFeedback';
import TeamSplash from './components/TeamSplash';
import './styles/styles.css';
import './styles/art-direction.css';
import './styles/modern-ui.css';
import './styles/battle-v2.css';
import './styles/battle-juice.css';
import './styles/menu-upgrade.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UiFeedback />
    <TeamSplash><App /></TeamSplash>
  </StrictMode>,
);
