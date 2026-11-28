import { useEffect, useId, useRef } from 'react';

type Edge = 'top' | 'right' | 'bottom' | 'left';
type Point = [number, number];
const EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];
const PHASE = [0, 1.9, 4.1, 2.7];
const bell = (x: number, center: number, width: number) => Math.exp(-(((x - center) / width) ** 2));

// Broad pools at the storyboard corners; a thin film near faces and the title.
function depth(edge: Edge, s: number, time: number) {
  const phase = PHASE[EDGES.indexOf(edge)];
  const pool = edge === 'top' ? 9 + 50 * bell(s, .98, .14) + 23 * bell(s, .49, .15) + 25 * bell(s, .02, .12)
    : edge === 'bottom' ? 7 + 78 * bell(s, .01, .19) + 37 * bell(s, .99, .12)
    : edge === 'left' ? 7 + 56 * bell(s, .54, .15) + 82 * bell(s, 1, .19)
    : 8 + 68 * bell(s, .04, .2) + 32 * bell(s, .88, .18);
  // Travelling waves change the local contour, not the scale of the whole frame.
  const envelope = Math.min(1, pool / 40);
  return Math.max(5, pool + envelope * (9 * Math.sin(s * 16 - time * .48 + phase)
    + 4.5 * Math.sin(s * 33 + time * .29 + phase) + 3 * Math.sin(s * 51 - time * .18)));
}

function point(edge: Edge, s: number, distance: number): Point {
  if (edge === 'top') return [s * 1600, distance];
  if (edge === 'bottom') return [s * 1600, 900 - distance];
  if (edge === 'left') return [distance, s * 900];
  return [1600 - distance, s * 900];
}

// Catmull-Rom to cubic Bezier: smoothly connected bulges without polygon corners.
function smooth(points: Point[]) {
  let result = `L${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(points.length - 1, i + 2)];
    result += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(2)},${(b[1] + (c[1] - a[1]) / 6).toFixed(2)} `
      + `${(c[0] - (d[0] - b[0]) / 6).toFixed(2)},${(c[1] - (d[1] - b[1]) / 6).toFixed(2)} ${c[0].toFixed(2)},${c[1].toFixed(2)}`;
  }
  return result;
}

function surface(edge: Edge, time: number, spread: number) {
  const points: Point[] = Array.from({ length: 45 }, (_, i) => {
    const s = -.04 + i / 44 * 1.08;
    return point(edge, s, Math.max(2, depth(edge, s, time) + spread));
  });
  const start = edge === 'top' ? 'M-64,-64' : edge === 'bottom' ? 'M-64,964'
    : edge === 'left' ? 'M-64,-36' : 'M1664,-36';
  const end = edge === 'top' ? 'L1664,-64Z' : edge === 'bottom' ? 'L1664,964Z'
    : edge === 'left' ? 'L-64,936Z' : 'L1664,936Z';
  return start + smooth(points) + end;
}

const DROPS = [
  { edge: 'top', s: .34, r: 10 }, { edge: 'top', s: .59, r: 9 }, { edge: 'top', s: .91, r: 13 },
  { edge: 'left', s: .4, r: 10 }, { edge: 'left', s: .62, r: 13 }, { edge: 'left', s: .85, r: 9 },
  { edge: 'right', s: .17, r: 11 }, { edge: 'right', s: .69, r: 9 },
  { edge: 'bottom', s: .12, r: 13 }, { edge: 'bottom', s: .88, r: 10 },
] as const;

export default function LiquidPaintFrame() {
  const svg = useRef<SVGSVGElement>(null);
  const elapsed = useRef(0);
  const filterId = `paint-merge-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  useEffect(() => {
    const root = svg.current;
    if (!root) return;
    const paths = [...root.querySelectorAll<SVGPathElement>('[data-edge]')];
    const drops = [...root.querySelectorAll<SVGEllipseElement>('[data-drop]')];
    const drips = [...root.querySelectorAll<SVGPathElement>('[data-drip]')];
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, previous = 0;

    function draw(time: number) {
      paths.forEach(path => path.setAttribute('d', surface(path.dataset.edge as Edge, time, Number(path.dataset.spread))));
      drops.forEach((drop, i) => {
        const spec = DROPS[i], phase = time * .36 + i * 1.73;
        const s = spec.s + Math.sin(time * .11 + i) * .018;
        const radius = spec.r * (1 + .1 * Math.sin(phase));
        // The neck merges with the pool, stretches, then separates into a drop.
        const distance = depth(spec.edge, s, time) + radius * (1.05 + 1.1 * Math.sin(phase));
        const [x, y] = point(spec.edge, s, distance);
        drop.setAttribute('cx', x.toFixed(2)); drop.setAttribute('cy', y.toFixed(2));
        drop.setAttribute('rx', (radius * (1 - .08 * Math.sin(phase))).toFixed(2));
        drop.setAttribute('ry', (radius * (1 + .15 * Math.sin(phase))).toFixed(2));
      });
      drips.forEach((drip, i) => {
        const x = [175, 1500][i] + Math.sin(time * .23 + i) * 8;
        const y = depth('top', x / 1600, time) - 4;
        const length = 24 + 22 * (.5 + .5 * Math.sin(time * .42 + i * 2.8));
        const tip = y + length;
        drip.setAttribute('d', `M${x - 10},${y}C${x - 13},${y + 15} ${x - 5},${tip - 16} ${x - 9},${tip - 5}C${x - 17},${tip + 17} ${x + 17},${tip + 17} ${x + 9},${tip - 5}C${x + 5},${tip - 16} ${x + 13},${y + 15} ${x + 10},${y}Z`);
      });
      root!.dataset.fluidTime = time.toFixed(3);
    }
    function tick(now: number) {
      if (now - previous >= 1000 / 30) {
        elapsed.current += Math.min((now - previous) / 1000, .1);
        previous = now;
        draw(elapsed.current);
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      draw(elapsed.current);
      if (!preference.matches && !document.hidden) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    preference.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <svg ref={svg} className="start-paint-frame" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filterId} x="-10%" y="-15%" width="120%" height="130%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="soft" />
          <feColorMatrix in="soft" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -7" result="body" />
          <feMorphology in="body" operator="erode" radius="2" result="inside" />
          <feComposite in="body" in2="inside" operator="out" result="edge" />
          <feFlood floodColor="#8bd663" floodOpacity=".65" result="rim-color" />
          <feComposite in="rim-color" in2="edge" operator="in" result="rim" />
          <feMerge><feMergeNode in="body" /><feMergeNode in="rim" /></feMerge>
        </filter>
      </defs>
      <g fill="#48b8bf" opacity=".27">
        {EDGES.map(edge => <path key={edge} data-edge={edge} data-spread="19" d={surface(edge, 0, 19)} />)}
      </g>
      <g className="start-liquid-body" fill="#19bac5" filter={`url(#${filterId})`}>
        {EDGES.map(edge => <path key={edge} data-edge={edge} data-spread="0" d={surface(edge, 0, 0)} />)}
        {DROPS.map((drop, i) => <ellipse key={i} data-drop={i} cx={point(drop.edge, drop.s, depth(drop.edge, drop.s, 0))[0]} cy={point(drop.edge, drop.s, depth(drop.edge, drop.s, 0))[1]} rx={drop.r} ry={drop.r} />)}
        {[0, 1].map(i => <path key={i} data-drip={i} />)}
      </g>
    </svg>
  );
}
