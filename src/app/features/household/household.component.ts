import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { FamilyListsDemoStore } from '../../core/data/family-lists-demo.store';

@Component({
  selector: 'app-household',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <main>
      <a mat-button routerLink="/lists"><mat-icon>arrow_back</mat-icon> Back to lists</a>
      <h1>Household settings</h1>
      <p>Demo roster</p>
      @for (member of store.demoMembers; track member.initials) {
        <p>{{ member.name }} - {{ member.role }}</p>
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class HouseholdComponent {
  readonly store = inject(FamilyListsDemoStore);
}
