import { createApiClient } from '@konect/shared';

export const dynamic = 'force-dynamic';
export default async function Home() {
  const api = createApiClient(process.env.API_URL || 'http://localhost:4000/api');
  const posts = await api.posts().catch(() => null);
  return <main><p className="eyebrow">KONECT / BLOG</p><h1>Ideas bring us together.</h1><p>Stories and updates from the Konect community.</p><section><h2>Latest stories</h2>{posts ? posts.map(post => <article key={post.id}><h3>{post.title}</h3><p>{post.excerpt}</p></article>) : <p>Start the API to see the latest stories.</p>}</section></main>;
}
