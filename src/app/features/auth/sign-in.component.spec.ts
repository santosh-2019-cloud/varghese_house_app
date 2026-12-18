import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Backend } from '../../core/data/backend';
import { SignInComponent } from './sign-in.component';

describe('SignInComponent', () => {
  for (const configured of [true, false]) {
    it(`${configured ? 'offers' : 'hides'} Google sign-in when the backend ${configured ? 'advertises' : 'omits'} Google`, async () => {
      const social = jasmine.createSpy('social').and.resolveTo({ data: null, error: new Error('Unavailable') });
      TestBed.configureTestingModule({
        imports: [SignInComponent],
        providers: [provideRouter([]), {
          provide: Backend,
          useValue: {
            verifiedSession: () => Promise.resolve(false),
            client: () => Promise.resolve({ auth: {
              getMethods: () => Promise.resolve({ data: { social: configured ? [{ id: 'google' }] : [] } }),
              signIn: { social },
            } }),
          },
        }],
      });
      const fixture = TestBed.createComponent(SignInComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const page: HTMLElement = fixture.nativeElement;
      expect(!!page.querySelector('.google-sign-in')).toBe(configured);
      expect(page.querySelector('input[type=email]')).not.toBeNull();
      if (configured) {
        await fixture.componentInstance.signInWithGoogle();
        expect(social).toHaveBeenCalledOnceWith({
          provider: 'google', callbackURL: new URL('auth/sign-in', document.baseURI).href,
        });
        expect(fixture.componentInstance.message()).toContain('Try again or sign in with email');
      }
    });
  }
});