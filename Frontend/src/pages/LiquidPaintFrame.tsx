import { useEffect, useId, useRef } from 'react';

type Edge = 'top' | 'right' | 'bottom' | 'left';
type Point = [number, number];
type Surge = { center: number; width: number; height: number; rate: number; phase: number };
const EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];
const PHASE = [0, 1.9, 4.1, 2.7];
const bell = (x: number, center: number, width: number) => Math.exp(-(((x - center) / width) ** 2));

// Broad pools at the storyboard corners; a thin film near faces and the title.
function depth(edge: Edge, s: number, time: number, surges: Surge[] = []) {
  const phase = PHASE[EDGES.indexOf(edge)];
  const pool = edge === 'top' ? 9 + 50 * bell(s, .98, .14) + 23 * bell(s, .49, .15) + 25 * bell(s, .02, .12)
    : edge === 'bottom' ? 7 + 78 * bell(s, .01, .19) + 37 * bell(s, .99, .12)
    : edge === 'left' ? 7 + 56 * bell(s, .54, .15) + 82 * bell(s, 1, .19)
    : 8 + 68 * bell(s, .04, .2) + 32 * bell(s, .88, .18);
  // Travelling waves change the local contour, not the scale of the whole frame.
  const envelope = Math.min(1, pool / 40);
  const surge = surges.reduce((sum, wave) => {
    const position = wave.center + .14 * Math.sin(time * wave.rate + wave.phase);
    const swell = .4 + .6 * Math.sin(time * wave.rate * .77 + wave.phase) ** 2;
    return sum + wave.height * swell * bell(s, position, wave.width);
  }, 0);
  const ripple = 15 * Math.sin(s * 18 - time * .88 + phase)
    + 7 * Math.sin(s * 36 + time * .54 + phase) + 3 * Math.sin(s * 61 - time * .36);
  return Math.min(115, Math.max(4, pool + surge + envelope * ripple));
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

function surface(edge: Edge, time: number, spread: number, surges: Surge[] = []) {
  const points: Point[] = Array.from({ length: 45 }, (_, i) => {
    const s = -.04 + i / 44 * 1.08;
    return point(edge, s, Math.max(2, depth(edge, s, time, surges) + spread));
  });
  const start = edge === 'top' ? 'M-64,-64' : edge === 'bottom' ? 'M-64,964'
    : edge === 'left' ? 'M-64,-36' : 'M1664,-36';
  const end = edge === 'top' ? 'L1664,-64Z' : edge === 'bottom' ? 'L1664,964Z'
    : edge === 'left' ? 'L-64,936Z' : 'L1664,936Z';
  return start + smooth(points) + end;
}

const PIGMENTS = ['#318ee4', '#e84e63', '#7bc95b', '#f0c847'];
const EDGE_WASH = ['#69aef2', '#f1a35d', '#a6d977', '#778ce5'];
const DROP_COUNT = 16;
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

type Drop = { edge: Edge; s: number; born: number; life: number; size: number; drift: number };
function newDrop(edge: Edge, time: number): Drop {
  return {
    edge, s: randomBetween(.08, .92), born: time + randomBetween(.35, 2.9),
    life: randomBetween(.85, 2.3), size: randomBetween(4, 13), drift: randomBetween(-.044, .044),
  };
}

export default function LiquidPaintFrame() {
  const svg = useRef<SVGSVGElement>(null);
  const elapsed = useRef(0);
  const pigmentId = `paint-pigment-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const filterId = `paint-merge-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  useEffect(() => {
    const root = svg.current;
    if (!root) return;
    const paths = [...root.querySelectorAll<SVGPathElement>('[data-edge]')];
    const drops = [...root.querySelectorAll<SVGEllipseElement>('[data-drop]')];
    const drips = [...root.querySelectorAll<SVGPathElement>('[data-drip]')];
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, previous = 0;
    const surges = Object.fromEntries(EDGES.map(edge => [
      edge, Array.from({length: 3}, (_, i): Surge => ({
        center: .16 + i * .31 + randomBetween(-.065, .065),
        width: randomBetween(.035, .105), height: randomBetween(14, 44),
        rate: randomBetween(.3, .75), phase: randomBetween(0, Math.PI * 2),
      })),
    ])) as Record<Edge, Surge[]>;
    const droplets = drops.map((_, i) => newDrop(EDGES[i % EDGES.length], elapsed.current));
    const motionAllowed = () => !preference.matches && document.documentElement.dataset.motion !== 'reduced';

    function draw(time: number) {
      paths.forEach(path => {
        const edge = path.dataset.edge as Edge;
        path.setAttribute('d', surface(edge, time, Number(path.dataset.spread), surges[edge]));
      });
      drops.forEach((element, i) => {
        let drop = droplets[i];
        if (time >= drop.born + drop.life) drop = droplets[i] = newDrop(drop.edge, time);
        if (time < drop.born || !motionAllowed()) {
          element.setAttribute('opacity', '0');
          return;
        }
        const age = (time - drop.born) / drop.life;
        const s = drop.s + age * drop.drift;
        const distance = depth(drop.edge, drop.s, drop.born, surges[drop.edge]) + drop.size * (.4 + 4.3 * age);
        const [x, y] = point(drop.edge, s, distance);
        const grow = Math.min(1, .25 + 9 * age);
        const shrink = 1 - .8 * age ** 2;
        const radius = drop.size * grow * shrink;
        const vertical = drop.edge === 'top' || drop.edge === 'bottom';
        element.setAttribute('cx', x.toFixed(2));
        element.setAttribute('cy', y.toFixed(2));
        element.setAttribute('rx', (radius * (vertical ? .84 : 1.22)).toFixed(2));
        element.setAttribute('ry', (radius * (vertical ? 1.22 : .84)).toFixed(2));
        element.setAttribute('opacity', Math.min(1, (1 - age) / .36).toFixed(2));
      });
      drips.forEach((drip, i) => {
        const x = [175, 1500][i] + Math.sin(time * .23 + i) * 8;
        const y = depth('top', x / 1600, time, surges.top) - 4;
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
      if (motionAllowed() && !document.hidden) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    preference.addEventListener('change', sync);
    window.addEventListener('paint-rush-preferences', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener('change', sync);
      window.removeEventListener('paint-rush-preferences', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <svg ref={svg} className="start-paint-frame" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={pigmentId} gradientUnits="userSpaceOnUse" x1="120" y1="0" x2="1450" y2="900" colorInterpolation="sRGB">
          <stop stopColor={PIGMENTS[0]} />
          <stop offset=".22" stopColor={PIGMENTS[0]} />
          <stop offset=".34" stopColor="#8f6ed0" />
          <stop offset=".44" stopColor={PIGMENTS[1]} />
          <stop offset=".57" stopColor={PIGMENTS[1]} />
          <stop offset=".67" stopColor="#f39d5c" />
          <stop offset=".76" stopColor={PIGMENTS[3]} />
          <stop offset=".88" stopColor={PIGMENTS[2]} />
          <stop offset="1" stopColor={PIGMENTS[2]} />
        </linearGradient>
        <filter id={filterId} x="-10%" y="-15%" width="120%" height="130%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="soft" />
          <feColorMatrix in="soft" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -7" result="body" />
          <feMorphology in="body" operator="erode" radius="2" result="inside" />
          <feComposite in="body" in2="inside" operator="out" result="edge" />
          <feFlood floodColor="#b7ead0" floodOpacity=".48" result="rim-color" />
          <feComposite in="rim-color" in2="edge" operator="in" result="rim" />
          <feMerge><feMergeNode in="body" /><feMergeNode in="rim" /></feMerge>
        </filter>
      </defs>
      <g opacity=".24">
        {EDGES.map(edge => <path key={edge} data-edge={edge} data-spread="15" fill={EDGE_WASH[EDGES.indexOf(edge)]} d={surface(edge, 0, 15)} />)}
      </g>
      <g className="start-liquid-body" fill={`url(#${pigmentId})`} filter={`url(#${filterId})`}>
        {EDGES.map(edge => <path key={edge} data-edge={edge} data-spread="0" d={surface(edge, 0, 0)} />)}

        {[0, 1].map(i => <path key={i} data-drip={i} />)}
      </g>
      <g fill={`url(#${pigmentId})`}>
        {Array.from({length: DROP_COUNT}, (_, i) => <ellipse key={i} data-drop={i} opacity={0} />)}
      </g>
    </svg>
  );
}
