/**
 * @packageDocumentation
 *
 * The views of the site: the shell every page is wrapped in (header, footer,
 * navigation, install prompts, the service worker). Pages import them from
 * here. The views import each other by relative path, and nothing in the
 * domain imports a view.
 */
export { BarePage } from './bare-page';
export { MessagePage } from './bare-page';
export { Logo } from './logo';
export { ServiceWorker } from './service-worker';
export { SiteFooter } from './site-footer';
export { SiteHeader } from './site-header';
export { SiteShell } from './shell';
export { ThemeScript } from './theme-script';
