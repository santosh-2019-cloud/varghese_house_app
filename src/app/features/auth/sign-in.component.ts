import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Backend } from '../../core/data/backend';

@Component({
  selector: 'app-sign-in',
  imports: [FormsModule],
  template: `
    <main class="account">
      <h1>Family Lists</h1>
      <h2>{{ mode() === 'signup' ? 'Create an account' : mode() === 'reset' ? 'Reset password' : 'Sign in' }}</h2>
      @if (googleAvailable() && mode() !== 'reset') {
        <button class="google-sign-in" type="button" [disabled]="busy()" (click)="signInWithGoogle()">Continue with Google</button>
      }
      <form (ngSubmit)="submit()" ngNativeValidate>
        @if (mode() === 'signup') {
          <label>Name <input name="name" [(ngModel)]="name" required autocomplete="name"></label>
        }
        @if (mode() !== 'reset') {
          <label>Email <input name="email" [(ngModel)]="email" type="email" required autocomplete="email"></label>
        }
        <label>Password <input name="password" [(ngModel)]="password" type="password" required [attr.autocomplete]="mode() === 'signin' ? 'current-password' : 'new-password'"></label>
        <button type="submit" [disabled]="busy()">{{ mode() === 'signin' ? 'Sign in' : mode() === 'signup' ? 'Create account' : 'Set password' }}</button>
        @if (mode() === 'signin') {
          <button type="button" [disabled]="busy() || !email" (click)="recover()">Send password reset link</button>
        }
        <button type="button" [disabled]="busy()" (click)="mode.set(mode() === 'signin' ? 'signup' : 'signin')">{{ mode() === 'signin' ? 'Create an account' : 'Back to sign in' }}</button>
      </form>
      <p role="status">{{ message() }}</p>
    </main>
  `,
  styles: [`
    .account { max-width: 28rem; margin: 0 auto; padding: 3rem 1.25rem; }
    h1 { color: #155e4b; font-family: 'DM Serif Display', serif; }
    form, label { display: grid; gap: .65rem; }
    input, button { min-height: 44px; padding: .5rem; }
    .google-sign-in { width: 100%; margin-bottom: 1rem; border: 1px solid #78857e; border-radius: 6px; background: white; color: #20302b; font-weight: 600; }
  `],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SignInComponent {
  private readonly backend = inject(Backend);
  private readonly router = inject(Router);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  readonly mode = signal<'signin' | 'signup' | 'reset'>(this.token ? 'reset' : 'signin');
  readonly message = signal('');
  readonly busy = signal(false);
  readonly googleAvailable = signal(false);
  email = '';
  name = '';
  password = '';

  ngOnInit() {
    const invitation = new URLSearchParams(location.hash.slice(1)).get('invite');
    if (invitation && /^[0-9a-f]{64}$/.test(invitation)) {
      this.backend.invitation.set(invitation);
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    if (!this.token) void this.backend.verifiedSession().then((verified) => {
      if (verified) void this.router.navigate(['/household']);
    }).catch(() => {});
    if (!this.token) void this.backend.client().then(({ auth }) => auth.getMethods()).then(({ data }) => {
      this.googleAvailable.set(data?.social.some((provider) => provider.id === 'google') ?? false);
    }).catch(() => {});
  }

  async signInWithGoogle() {
    if (!this.googleAvailable()) return;
    await this.run(async () => {
      const { auth } = await this.backend.client();
      const { data, error } = await auth.signIn.social({ provider: 'google', callbackURL: this.callback() });
      if (error || !data?.url) throw new Error('Could not start Google sign-in. Try again or sign in with email.');
      this.backend.retainInvitationForRedirect();
      location.assign(data.url);
    });
  }

  async submit() {
    await this.run(async () => {
      const { auth } = await this.backend.client();
      const email = this.email.trim();
      const password = this.password;
      if (this.mode() === 'signup') {
        const { error } = await auth.signUp.email({ email, password, name: this.name.trim(), callbackURL: this.callback() });
        if (error) throw error;
        this.message.set('Check your email to verify your account, then sign in.');
        this.mode.set('signin');
      } else if (this.mode() === 'reset' && this.token) {
        const { error } = await auth.resetPassword({ token: this.token, newPassword: password });
        if (error) throw error;
        await this.router.navigate(['/auth/sign-in'], { replaceUrl: true });
        this.message.set('Password updated. Sign in with your new password.');
        this.mode.set('signin');
      } else {
        const { error } = await auth.signIn.email({ email, password });
        if (error) throw error;
        if (!(await this.backend.verifiedSession())) throw new Error('Verify your email before signing in.');
        await this.router.navigate(['/household']);
      }
      this.password = '';
    });
  }

  async recover() {
    await this.run(async () => {
      const { error } = await (await this.backend.client()).auth.requestPasswordReset({ email: this.email.trim(), redirectTo: this.callback() });
      if (error) throw error;
      this.message.set('If the account exists, a password reset link is on its way.');
    });
  }

  private callback() {
    return new URL('auth/sign-in', document.baseURI).href;
  }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    try { await action(); }
    catch (error) {
      this.message.set(error instanceof Error ? error.message : 'This request could not be completed.');
    } finally { this.busy.set(false); }
  }
}
