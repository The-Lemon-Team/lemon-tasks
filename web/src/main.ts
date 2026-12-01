import { provideHttpClient } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideLemonHeroesAssets } from '@lemon/universe-ui';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';

const heroesWebUrl =
  typeof window !== 'undefined' && window.location?.hostname
    ? `http://${window.location.hostname}:4250`
    : 'http://localhost:4250';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(),
    provideRouter(routes, withComponentInputBinding()),
    provideLemonHeroesAssets(heroesWebUrl),
  ],
}).catch((err) => console.error(err));
