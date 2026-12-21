import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { createApiClient, type Message } from '@konect/shared';
import './style.css';
const api = createApiClient(import.meta.env.VITE_API_URL || 'http://localhost:4000/api');
function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api.messages().then(setMessages).catch(() => setError('Could not connect to the API.')); }, []);
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    try { const message = await api.sendMessage('Guest', text); setMessages(current => [...current, message]); setText(''); setError(''); }
    catch { setError('Message could not be sent.'); }
  }
  return <main><p className="eyebrow">KONECT / CHAT</p><h1>Conversation</h1><p>Say hello to your community.</p><div className="messages">{messages.map(message => <article key={message.id}><strong>{message.author}</strong><p>{message.text}</p></article>)}</div>{error && <p role="alert">{error}</p>}<form onSubmit={send}><label htmlFor="message">Your message</label><div><input id="message" value={text} onChange={event => setText(event.target.value)} maxLength={2000} placeholder="Write a message"/><button>Send</button></div></form></main>;
}
createRoot(document.getElementById('root')!).render(<App />);
