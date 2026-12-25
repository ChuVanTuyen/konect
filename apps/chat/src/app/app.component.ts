import { Component, OnInit } from '@angular/core';
import { createApiClient, type Message } from '@konect/shared';

@Component({
  selector: 'app-root',
  standalone: true,
  template: `
    <main>
      <p class="eyebrow">KONECT / CHAT</p>
      <h1>Conversation</h1>
      <p>Say hello to your community.</p>
      <div class="messages">
        @for (message of messages; track message.id) {
          <article><strong>{{ message.author }}</strong><p>{{ message.text }}</p></article>
        }
      </div>
      @if (error) { <p role="alert">{{ error }}</p> }
      <form (submit)="send($event)">
        <label for="message">Your message</label>
        <div>
          <input #messageInput id="message" [value]="text" (input)="text = messageInput.value"
            maxlength="2000" placeholder="Write a message" />
          <button type="submit" [disabled]="sending">Send</button>
        </div>
      </form>
    </main>
  `
})
export class AppComponent implements OnInit {
  private readonly api = createApiClient('/api');
  messages: Message[] = [];
  text = '';
  error = '';
  sending = false;

  async ngOnInit() {
    try { this.messages = await this.api.messages(); }
    catch { this.error = 'Could not connect to the API.'; }
  }

  async send(event: Event) {
    event.preventDefault();
    if (!this.text.trim() || this.sending) return;
    const text = this.text;
    this.sending = true;
    try {
      const message = await this.api.sendMessage('Guest', text);
      this.messages = [...this.messages, message];
      if (this.text === text) this.text = '';
      this.error = '';
    } catch { this.error = 'Message could not be sent.'; }
    finally { this.sending = false; }
  }
}
