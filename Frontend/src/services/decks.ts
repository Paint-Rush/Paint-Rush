import type { AuthToken } from './auth';
import { DECK_SIZE } from './cards';

async function deckJson(method: 'GET' | 'PUT', token: AuthToken, body: unknown, request: typeof fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await request('/users/me/deck', {
      method,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error('서버에 연결할 수 없습니다.');
  }
  if (response.status === 401) throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  if (!response.ok) throw new Error(method === 'GET' ? '덱을 불러오지 못했습니다.' : '덱을 저장하지 못했습니다.');
  try {
    return await response.json();
  } catch {
    throw new Error('서버 응답을 확인할 수 없습니다.');
  }
}

function readCards(body: unknown): string[] {
  if (!body || typeof body !== 'object' || !('cards' in body) || !Array.isArray(body.cards)
    || body.cards.length !== DECK_SIZE || !body.cards.every((card) => typeof card === 'string' && card)) {
    throw new Error('서버 응답을 확인할 수 없습니다.');
  }
  return body.cards as string[];
}

export async function loadDeck(token: AuthToken, request: typeof fetch = fetch): Promise<string[]> {
  return readCards(await deckJson('GET', token, null, request));
}

export async function saveDeck(token: AuthToken, cards: string[], request: typeof fetch = fetch): Promise<string[]> {
  if (cards.length !== DECK_SIZE) throw new Error(`덱은 카드 ${DECK_SIZE}장으로 구성해야 합니다.`);
  return readCards(await deckJson('PUT', token, { cards }, request));
}
