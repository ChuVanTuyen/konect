export interface HealthResponse { status: 'ok'; service: string }
export interface Post { id: number; title: string; excerpt: string }
export interface Message { id: number; author: string; text: string }

export function createApiClient(baseUrl: string) {
  const base = baseUrl.replace(/\/$/, '');
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${base}${path}`, init);
    if (!response.ok) throw new Error(`API request failed: ${response.status}`);
    return response.json() as Promise<T>;
  }
  return {
    health: () => request<HealthResponse>('/health'),
    posts: () => request<Post[]>('/posts'),
    messages: () => request<Message[]>('/messages'),
    sendMessage: (author: string, text: string) => request<Message>('/messages', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ author, text })
    })
  };
}
