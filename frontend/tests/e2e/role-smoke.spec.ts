import { expect, type Page, test } from '@playwright/test';

const password = process.env.SMOKE_PASSWORD || 'GourmeGo123!';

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

test.describe('customer smoke flow', () => {
  test('login, browse, checkout path, profile navigation, and logout', async ({ page }) => {
    await login(page, '/login', 'customer@gourmego.test', /\/$/);
    await expect(page.getByRole('navigation').getByRole('link', { name: /home/i })).toBeVisible();

    await page.goto('/checkout');
    await expect(page.getByRole('heading', { name: 'Your Cart', exact: true, level: 1 })).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /my profile/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Home', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /logout/i })).toBeVisible();

    await page.getByRole('button', { name: /logout/i }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('vendor smoke flow', () => {
  test('login and navigate dashboard, orders, analytics, financials, menu, settings', async ({ page }) => {
    await login(page, '/login/vendor', 'vendor@gourmego.test', /\/vendor$/);
    for (const path of ['/vendor', '/vendor/orders', '/vendor/analytics', '/vendor/financial', '/vendor/menu', '/vendor/settings']) {
      if (new URL(page.url()).pathname !== path) await page.goto(path);
      await expect(page.locator('body')).toContainText(/GourmeGo|Dashboard|Orders|Analytics|Financial|Menu|Settings/i);
    }
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();
  });
});

test.describe('rider smoke flow', () => {
  test('login and navigate dashboard, deliveries, earnings, profile, support', async ({ page }) => {
    await login(page, '/login/delivery', 'rider@gourmego.test', /\/rider$/);
    for (const path of ['/rider', '/rider/deliveries', '/rider/earnings', '/rider/profile', '/rider/support']) {
      if (new URL(page.url()).pathname !== path) await page.goto(path);
      await expect(page.locator('body')).toContainText(/Rider|Deliveries|Earnings|Profile|Support/i);
    }
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();
  });
});

test.describe('admin smoke flow', () => {
  test('login and navigate users, restaurants, orders, settlements, system, and rejection UI', async ({ page }) => {
    await login(page, '/login/admin', 'admin@gourmego.test', /\/admin$/);
    for (const path of ['/admin', '/admin/users', '/admin/restaurants', '/admin/orders', '/admin/settlements', '/admin/system']) {
      if (new URL(page.url()).pathname !== path) await page.goto(path);
      await expect(page.locator('body')).toContainText(/Admin|Users|Restaurants|Orders|Settlements|System/i);
    }

    await page.goto('/admin/users');
    await expect(page.getByText(/reject/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();
  });
});
