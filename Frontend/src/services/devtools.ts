import type {AuthToken} from './auth';
import {hubRequest} from './hub';
const PREVIEW_KEY = 'paint-rush-dev-preview-token';

export async function devEnabled(token: AuthToken | null) {
  if (!token) return false;
  try {
    const response = await fetch('/api/dev/features', {
      headers: { Authorization: `Bearer ${token.access_token}` },
      signal: AbortSignal.timeout(3000),
    });
    return response.ok && (await response.json()).enabled === true;
  } catch {
    return false;
  }
}

export function openDevPreview(route: string, token: AuthToken) {
  const tab = window.open('about:blank', '_blank');
  if (!tab) return false;
  try {
    tab.sessionStorage.setItem(PREVIEW_KEY, token.access_token);
    tab.opener = null;
    tab.location.replace(`design-preview.html?screen=${route}`);
    return true;
  } catch {
    tab.close();
    return false;
  }
}

export function previewToken(): AuthToken | null {
  try {
    const access_token = sessionStorage.getItem(PREVIEW_KEY);
    return access_token ? {access_token, token_type:'bearer'} : null;
  } catch {
    return null;
  }
}
export type PracticeScenario = 'default'|'ultimate'|'countdown';
export const openPractice=(token:AuthToken,character_id:string,map_id:string,colorizer_test=false,scenario:PracticeScenario='default')=>hubRequest<{room_id:string}>('/api/dev/practice',token,{method:'POST',body:JSON.stringify({character_id,map_id,colorizer_test,scenario})});
export const closePractice=(token:AuthToken)=>hubRequest('/api/dev/practice/leave',token,{method:'POST'});
