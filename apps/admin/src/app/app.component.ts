import { Component, OnInit } from '@angular/core';
import { createApiClient } from '@konect/shared';

@Component({
  selector: 'app-root',
  standalone: true,
  template: `<main><p class="eyebrow">KONECT / ADMIN</p><h1>Dashboard</h1><p>Manage your community from one place.</p><section><h2>API status</h2><p>{{ status }}</p></section></main>`
})
export class AppComponent implements OnInit {
  status = 'Checking connection…';
  async ngOnInit() {
    try {
      const health = await createApiClient('/api').health();
      this.status = `${health.service}: ${health.status}`;
    } catch { this.status = 'API unavailable'; }
  }
}
