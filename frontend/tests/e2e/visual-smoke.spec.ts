import { expect, type Page, test } from '@playwright/test';

const password = process.env.SMOKE_PASSWORD || 'GourmeGo123!';

const roleSuites = [
  {
    name: 'customer',
    loginPath: '/login',
    email: 'customer@gourmego.test',
    landing: /\/$/,
    routes: ['/', '/profile', '/checkout'],
  },
  {
    name: 'vendor',
    loginPath: '/login/vendor',
    email: 'vendor@gourmego.test',
    landing: /\/vendor$/,
    routes: ['/vendor', '/vendor/orders', '/vendor/analytics', '/vendor/financial'],
  },
  {
    name: 'rider',
    loginPath: '/login/delivery',
    email: 'rider@gourmego.test',
    landing: /\/rider$/,
    routes: ['/rider', '/rider/deliveries'],
  },
  {
    name: 'admin',
    loginPath: '/login/admin',
    email: 'admin@gourmego.test',
    landing: /\/admin$/,
    routes: ['/admin', '/admin/users'],
  },
];

async function login(page: Page, path: string, email: string, landing: RegExp) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /log in/i }).click();
  // A suffix match on /login/vendor or /login/admin races the login request.
  await expect(page).toHaveURL(url => !url.pathname.startsWith('/login') && landing.test(url.pathname));
  // Wait for hydration and the authenticated layout before another navigation.
  if (path === '/login') {
    await expect(page.getByRole('button', { name: 'Open cart' }).filter({ visible: true }).first()).toBeVisible();
  } else {
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();
  }
}

test.describe('responsive visual smoke', () => {
  const viewports = [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'desktop', width: 1440, height: 900 },
  ];

  for (const suite of roleSuites) {
    test(`${suite.name} routes render at all breakpoints`, async ({ page }) => {
      await login(page, suite.loginPath, suite.email, suite.landing);
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        for (const route of suite.routes) {
          if (new URL(page.url()).pathname !== route) await page.goto(route);
          await expect(page.locator('body')).toBeVisible();
          await expect(page.locator('body')).not.toContainText(/Unhandled Runtime Error|Application error/i);
          await page.screenshot({
            path: `test-results/visual-smoke/${viewport.name}-${suite.name}${route.replaceAll('/', '-') || '-home'}.png`,
            fullPage: true,
          });
        }
      }
    });
  }
});
