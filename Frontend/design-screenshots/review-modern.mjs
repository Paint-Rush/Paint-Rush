import { build } from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const out='design-screenshots/modern-ui-review.html';
const built=await build({entryPoints:['src/design-preview.tsx'],outfile:'review.js',bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',minify:true,loader:{'.png':'dataurl'}});
const css=built.outputFiles.find(x=>x.path.endsWith('.css'))?.text ?? '';
const js=built.outputFiles.find(x=>!x.path.endsWith('.css')).text;
writeFileSync(out,`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${pathToFileURL(process.cwd()+'/public/').href}"><style>${css}</style><div id="root"></div><script>${js.replaceAll('</script','<\\/script')}</script>`);
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const url=pathToFileURL(process.cwd()+'/'+out).href;
const checks=[];
for (const [width,height] of [[1600,900],[390,844],[844,390],[320,640],[2560,1080]]) {
 await page.setViewportSize({width,height});
 for (const screen of ['auth','lobby','deck','ranking','character','waiting','ready','game','result']) {
  await page.goto(url+'?screen='+screen);await page.waitForTimeout(500);
  await page.locator('[aria-label="디자인 검수 화면"]').evaluate(e=>e.remove());
  const check=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,missing:[...document.images].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src),outside:[...document.querySelectorAll('button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&& (r.left< -1||r.right>innerWidth+1)}).map(e=>e.textContent.trim())}));
  checks.push({screen,width,height,...check});
  if(width===1600||width===390) await page.screenshot({path:`design-screenshots/modern-${screen}-${width===1600?'desktop':'mobile'}.png`});
 }
}
console.log(JSON.stringify({checks,errors}));
await page.goto(url+'?screen=deck');await page.waitForTimeout(200);await page.evaluate(()=>localStorage.removeItem('paint-rush-preview-deck'));await page.reload();
await page.getByRole('radio').first().focus();await page.keyboard.press('ArrowRight');
if(!await page.getByRole('radio').nth(1).evaluate(e=>e.getAttribute('aria-checked')==='true'))throw Error('Keyboard selection failed');
await page.getByRole('button',{name:'BOMB 넣기',exact:true}).click();
if(!await page.getByRole('radio').nth(1).getAttribute('aria-label').then(s=>s.includes('BOMB')))throw Error('Replacement failed');
await page.getByRole('button',{name:'공격',exact:true}).click();if(await page.locator('.deck-library-card').count()!==2)throw Error('Filter failed');
await page.getByRole('button',{name:'덱 저장',exact:true}).click();await page.getByText('저장했습니다.',{exact:true}).waitFor();await page.reload();
if(!await page.getByRole('radio').nth(1).getAttribute('aria-label').then(s=>s.includes('BOMB')))throw Error('Saved deck reload failed');
await page.goto(url+'?screen=deck&saveError=1');await page.getByRole('button',{name:'BOMB 넣기',exact:true}).click();await page.getByRole('button',{name:'덱 저장',exact:true}).click();await page.getByRole('alert').waitFor();
if(!await page.getByRole('button',{name:'덱 저장',exact:true}).isEnabled())throw Error('Error retry disabled');
await page.emulateMedia({reducedMotion:'reduce'});await page.reload();
const reduced=await page.locator('.deck-detail-card').evaluate(e=>getComputedStyle(e).animationName);
if(reduced!=='none')throw Error('Reduced motion failed');
console.log('Deck: keyboard, replace, filter, save/reload, error/retry; reduced motion PASS');
await browser.close();
