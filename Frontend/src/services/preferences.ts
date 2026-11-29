export interface Preferences { scale:number; motion:'system'|'reduced' }
const KEY='paint-rush-ui-preferences';
export function readPreferences():Preferences {try {const s=JSON.parse(localStorage.getItem(KEY)||'{}');return {scale:[100,110,120].includes(s.scale)?s.scale:110,motion:s.motion==='reduced'?'reduced':'system'};}catch{return {scale:110,motion:'system'};}}
export function applyPreferences(p:Preferences) {document.documentElement.style.setProperty('--ui-scale',String(p.scale/100));document.documentElement.dataset.motion=p.motion;}
export function savePreferences(p:Preferences){try{localStorage.setItem(KEY,JSON.stringify(p));}catch{}applyPreferences(p);window.dispatchEvent(new Event('paint-rush-preferences'));}
applyPreferences(readPreferences());
