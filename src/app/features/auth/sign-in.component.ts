import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-sign-in',
  template: `
    <main>
      <h1>Sign in</h1>
      <p>Authentication is available in the deployed Amplify backend after the sign-in flow is implemented.</p>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SignInComponent {}
