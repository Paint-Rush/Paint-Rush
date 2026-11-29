import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const result=await build({stdin:{contents:"export {Camera} from './src/game/camera';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {Camera}=await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
function camera(){const c=new Camera();c.configure(1000,600,1920,1920);c.track({x:960,y:960},1/60,false);return c;}
test('follow eases toward a new tile and converges without overshoot',()=>{const c=camera(),x=c.x;c.track({x:1080,y:960},1/60,false);assert(c.x>x&&c.x<1080);for(let i=0;i<120;i++)c.track({x:1080,y:960},1/60,false);assert(Math.abs(c.x-1080)<.01);assert(c.zoom>1);});
test('overview eases to fit the entire map and returns to local view',()=>{const c=camera(),zoom=c.zoom;c.track({x:960,y:960},1/60,true);assert(c.zoom<zoom&&c.zoom>1);for(let i=0;i<120;i++)c.track({x:960,y:960},1/60,true);assert(Math.abs(c.zoom-1)<.001);c.track({x:960,y:960},1/60,false);assert(c.zoom>1);});
test('corner tiles stay near the screen center and the minimap viewport stays in the map', () => {
  for (const [width, height] of [[1000, 600], [390, 760], [1900, 500]]) {
    const c = new Camera();
    c.configure(width, height, 960, 960);
    for (const x of [24, 936]) for (const y of [24, 936]) {
      c.track({ x, y }, 1 / 60, false, true);
      assert(Math.abs((x - c.x) * c.scale) <= width * .1);
      assert(Math.abs((y - c.y) * c.scale) <= height * .1);
      const view = c.viewport();
      assert(view.x >= 0 && view.y >= 0);
      assert(view.x + view.width <= 960 && view.y + view.height <= 960);
    }
    c.track({ x: 24, y: 24 }, 1 / 60, true, true);
    assert.equal(c.zoom, 1);
    assert.equal(c.x, 480);
    assert.equal(c.y, 480);
  }
});
test('easing is independent of frame rate',()=>{const a=camera(),b=camera();for(let i=0;i<60;i++)a.track({x:600,y:520},1/60,false);for(let i=0;i<30;i++)b.track({x:600,y:520},1/30,false);assert(Math.abs(a.x-b.x)<.0001);assert(Math.abs(a.y-b.y)<.0001);});
