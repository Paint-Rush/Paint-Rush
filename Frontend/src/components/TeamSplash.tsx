import { useEffect, useState, type ReactNode } from 'react';
import '../styles/team-splash.css';

const TEAM_NAME = '반갑대호그는 감히 전설이라고할 수 있다';
const SPLASH_MS = 2400;

export default function TeamSplash({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), SPLASH_MS);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVisible(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible]);

  return (
    <>
      <div className="team-splash-content" inert={visible}>{children}</div>
      {visible && (
        <section className="team-splash" aria-labelledby="team-splash-name">
          <div className="team-splash-lockup">
            <img className="team-splash-logo" src="art/team-logo.svg" alt="" width={120} height={100} />
            <h1 id="team-splash-name">{TEAM_NAME}</h1>
          </div>
          <button type="button" onClick={() => setVisible(false)}>건너뛰기</button>
        </section>
      )}
    </>
  );
}
