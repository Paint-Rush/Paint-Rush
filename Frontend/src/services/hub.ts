import type { AuthToken } from './auth';
export type HubSection = 'shop'|'profile'|'history'|'settings'|'help';
export interface Profile { user_id:number; username:string; display_name:string; preferred_character_id:string }
export interface PlayerStats { total_matches:number; wins:number; win_rate:number; total_kills:number; total_deaths:number; total_painted:number }
export interface MatchEntry { match_id:string; map_id:string; ended_at:string; placement:number; painted_tiles:number; kills:number; deaths:number; player_count:number }
export interface MatchHistory {total:number; matches:MatchEntry[]}
export interface ShopItem {card_id:string;price:number;max_owned:number}
export interface Receipt {request_id:string;card_id:string;price:number;gold_after:number;quantity:number}
export async function hubRequest<T>(path:string, token:AuthToken, init:RequestInit={}):Promise<T> {
 let response:Response;
 try { response=await fetch(path,{...init,headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json',...init.headers},signal:AbortSignal.timeout(10000)}); }
 catch {throw new Error('연결을 확인하고 다시 시도해 주세요.');}
 if(response.status===401) throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
 if(!response.ok){const body=await response.json().catch(()=>null);throw new Error(typeof body?.detail==='string'?body.detail:'요청을 처리하지 못했습니다. 다시 시도해 주세요.');}
 return response.json() as Promise<T>;
}
export const loadInventory=(t:AuthToken)=>hubRequest<{cards:Record<string,number>}>('/users/me/inventory',t);
export const loadShop=(t:AuthToken)=>hubRequest<{items:ShopItem[]}>('/shop',t);
export const purchaseCard=(t:AuthToken,id:string,key:string)=>hubRequest<Receipt>('/users/me/purchases',t,{method:'POST',body:JSON.stringify({card_id:id,request_id:key})});
