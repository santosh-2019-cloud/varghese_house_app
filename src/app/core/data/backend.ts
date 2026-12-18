import { Injectable, signal } from '@angular/core';
import { createClient } from '@aws-amplifygen3/backend-client-js';

const pendingInvitationKey = 'family-lists:oauth-invitation';

@Injectable({ providedIn: 'root' })
export class Backend {
  private connection?: Promise<ReturnType<typeof createClient>>;
  readonly userId = signal<string | null>(null);
  readonly householdId = signal<string | null>(null);
  readonly invitation = signal<string | null>(null);

  retainInvitationForRedirect(): void {
    const invitation = this.invitation();
    if (invitation) sessionStorage.setItem(pendingInvitationKey, invitation);
    else this.clearRedirectInvitation();
  }

  clearRedirectInvitation(): void {
    sessionStorage.removeItem(pendingInvitationKey);
  }

  client() {
    return this.connection ??= this.connect().catch((error: unknown) => {
      this.connection = undefined;
      throw error;
    });
  }

  private async connect() {
    const response = await fetch(new URL('family-lists-config.json', document.baseURI), { cache: 'no-store' });
    if (!response.ok) throw new Error('The household backend is not configured.');
    const { url, key } = await response.json();
    if (!url || !key) throw new Error('The household backend is not configured.');
    return createClient(url, key);
  }

  async verifiedSession(): Promise<boolean> {
    const { data } = await (await this.client()).auth.getSession();
    const user = data.session?.user;
    this.userId.set(user?.emailVerified ? user.id : null);
    if (this.userId()) {
      const invitation = sessionStorage.getItem(pendingInvitationKey);
      if (invitation) {
        if (!this.invitation() && /^[0-9a-f]{64}$/.test(invitation)) this.invitation.set(invitation);
        this.clearRedirectInvitation();
      }
    }
    return this.userId() !== null;
  }
}