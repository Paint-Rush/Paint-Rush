import { useEffect, useRef, useState, type ReactNode } from 'react';
import { screenTransition as playTransitionSfx } from '../game/sfx';
import '../styles/screen-transition.css';

interface ScreenTransitionProps {
  /** 화면을 구분하는 고유 키. 바뀔 때만 전환 애니메이션이 실행된다. */
  screenKey: string;
  /** 화면의 탐색 깊이. 이전 화면보다 깊으면 위로, 얕으면 아래로 슬라이딩한다. */
  depth: number;
  children: ReactNode;
}

interface OutgoingLayer {
  key: string;
  node: ReactNode;
}

const EXIT_MS = 520;
const ENTER_MS = 440;

/**
 * 라우터 없이 조건부 렌더링되는 페이지들을 감싸 전환 시 이전 화면을 잠깐 더 보여주며
 * 위/아래로 슬라이딩시킨다. 실제 unmount는 전환이 끝난 뒤 일어나므로 각 페이지의
 * 소켓/이펙트 로직은 그대로 유지된다.
 */
export default function ScreenTransition({ screenKey, depth, children }: ScreenTransitionProps) {
  const [outgoing, setOutgoing] = useState<OutgoingLayer | null>(null);
  const [direction, setDirection] = useState<'up' | 'down'>('up');
  const [isEntering, setIsEntering] = useState(false);
  const prevKey = useRef(screenKey);
  const prevDepth = useRef(depth);
  const prevChildren = useRef(children);
  const exitTimer = useRef<number | null>(null);
  const enterTimer = useRef<number | null>(null);

  useEffect(() => {
    if (screenKey === prevKey.current) return;

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dir: 'up' | 'down' = depth >= prevDepth.current ? 'up' : 'down';

    if (exitTimer.current) window.clearTimeout(exitTimer.current);
    if (enterTimer.current) window.clearTimeout(enterTimer.current);

    if (reducedMotion || (typeof document !== 'undefined' && document.hidden)) {
      setOutgoing(null);
      setIsEntering(false);
    } else {
      setDirection(dir);
      setOutgoing({ key: prevKey.current, node: prevChildren.current });
      setIsEntering(true);
      playTransitionSfx(dir === 'up' ? 'forward' : 'back');
      exitTimer.current = window.setTimeout(() => setOutgoing(null), EXIT_MS);
      enterTimer.current = window.setTimeout(() => setIsEntering(false), ENTER_MS);
    }

    prevKey.current = screenKey;
    prevDepth.current = depth;
  }, [screenKey, depth]);

  useEffect(() => {
    prevChildren.current = children;
  });

  useEffect(() => () => {
    if (exitTimer.current) window.clearTimeout(exitTimer.current);
    if (enterTimer.current) window.clearTimeout(enterTimer.current);
  }, []);

  return (
    <div className="screen-transition">
      {outgoing && (
        <div className={`screen-exit screen-exit-${direction}`} aria-hidden="true">
          {outgoing.node}
        </div>
      )}
      <div className={isEntering ? `screen-layer screen-enter screen-enter-${direction}` : 'screen-layer'}>
        {children}
      </div>
    </div>
  );
}
