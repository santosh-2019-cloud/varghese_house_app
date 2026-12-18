import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Backend } from '../../core/data/backend';

interface Household { id: string; name: string }
interface Member { user_id: string; display_name: string; role: string }

@Component({
  selector: 'app-household',
  imports: [FormsModule, RouterLink, MatButtonModule, MatIconModule],
  template: `
    <main>
      <a mat-button routerLink="/lists"><mat-icon>arrow_back</mat-icon> Back to lists</a>
      <h1>Household settings</h1>
      <button mat-button (click)="signOut()">Sign out</button>
      @if (households().length) {
        <label>Household <select [ngModel]="selected()?.id" (ngModelChange)="load($event)">
          @for (household of households(); track household.id) { <option [value]="household.id">{{ household.name }}</option> }
        </select></label>
        <ul>@for (member of members(); track member.user_id) {
          <li>{{ member.display_name }} ({{ member.role }})
            @if (isAdmin() && member.user_id !== backend.userId()) {
              <button mat-button [disabled]="busy()" (click)="remove(member)">Remove</button>
            }
          </li>
        }</ul>
        @if (isAdmin()) {
          <form (ngSubmit)="invite()" ngNativeValidate>
            <label>Invite by email <input name="email" [(ngModel)]="email" type="email" required></label>
            <button mat-button [disabled]="busy()">Create invite link</button>
          </form>
          @if (inviteLink()) { <label>Share this link <input readonly [value]="inviteLink()"></label> }
        }
      } @else {
        <form (ngSubmit)="create()" ngNativeValidate>
          <label>Household name <input name="household" [(ngModel)]="name" maxlength="80" required></label>
          <button mat-button [disabled]="busy()">Create household</button>
        </form>
      }
      @if (backend.invitation()) {
        <button mat-button [disabled]="busy()" (click)="accept()">Accept household invitation</button>
      }
      <p role="status">{{ message() }}</p>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`main { max-width: 48rem; margin: auto; padding: 1.5rem; } form, label { display: grid; gap: .5rem; margin-block: .75rem; } input, select { min-height: 44px; padding: .5rem; }`]
})
export class HouseholdComponent {
  readonly backend = inject(Backend);
  private readonly router = inject(Router);
  readonly households = signal<Household[]>([]);
  readonly selected = signal<Household | undefined>(undefined);
  readonly members = signal<Member[]>([]);
  readonly inviteLink = signal('');
  readonly message = signal('');
  readonly busy = signal(false);
  name = '';
  email = '';

  ngOnInit() { void this.run(() => this.load()); }

  async load(preferred = this.backend.householdId()) {
    const client = await this.backend.client();
    const { data, error } = await client.from('households').select('id,name').order('created_at');
    if (error) throw error;
    this.households.set(data ?? []);
    const household = this.households().find((row) => row.id === preferred) ?? this.households()[0];
    this.selected.set(household);
    this.backend.householdId.set(household?.id ?? null);
    this.members.set([]);
    this.inviteLink.set('');
    if (!household) return;
    const roster = await client.rpc('household_members', { target_household: household.id });
    if (roster.error) throw roster.error;
    if (this.selected()?.id === household.id) this.members.set(roster.data ?? []);
  }

  isAdmin() { return this.members().some((member) => member.user_id === this.backend.userId() && member.role === 'admin'); }

  create() { return this.run(async () => {
    const { data, error } = await (await this.backend.client()).rpc('create_household', { household_name: this.name });
    if (error) throw error;
    await this.load(data);
  }); }

  invite() { return this.run(async () => {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const { error } = await (await this.backend.client()).rpc('invite_member', {
      target_household: this.selected()?.id, invited_email: this.email, invite_token: token
    });
    if (error) throw error;
    this.inviteLink.set(new URL(`auth/sign-in#invite=${token}`, document.baseURI).href);
  }); }

  accept() { return this.run(async () => {
    const { data, error } = await (await this.backend.client()).rpc('accept_household_invite', { invite_token: this.backend.invitation() });
    if (error) throw error;
    this.backend.invitation.set(null);
    await this.load(data);
  }); }

  remove(member: Member) { return this.run(async () => {
    if (!confirm(`Remove ${member.display_name} from this household?`)) return;
    const { error } = await (await this.backend.client()).rpc('remove_household_member', { target_household: this.selected()?.id, target_user: member.user_id });
    if (error) throw error;
    await this.load();
  }); }

  signOut() { return this.run(async () => {
    const { error } = await (await this.backend.client()).auth.signOut();
    if (error) throw error;
    this.backend.userId.set(null);
    this.backend.householdId.set(null);
    await this.router.navigate(['/auth/sign-in']);
  }); }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    try { await action(); }
    catch { this.message.set('This request could not be completed. Check your connection and household access.'); }
    finally { this.busy.set(false); }
  }
}
