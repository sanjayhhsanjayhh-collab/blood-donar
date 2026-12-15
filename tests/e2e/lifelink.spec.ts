import { expect, test } from '@playwright/test';

test.describe('LIFE LINK Critical User Journeys', () => {
  test('landing page displays CTAs, live blood overview section, and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Connecting verified blood donors/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Become a Donor/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Request Blood/i })).toBeVisible();
    await expect(page.getByText('Live Blood Group Availability')).toBeVisible();
    await expect(page.getByText('Frequently Asked Questions')).toBeVisible();
  });

  test('navigates across public educational & discovery pages', async ({ page }) => {
    await page.goto('/eligibility');
    await expect(
      page.getByText(/LIFE LINK profiles never automatically mark a donor medically eligible/i)
    ).toBeVisible();

    await page.goto('/blood-groups');
    await expect(page.getByText('Component Storage Standards')).toBeVisible();
    await expect(page.getByRole('cell', { name: '5 days', exact: true })).toBeVisible();

    await page.goto('/search-donors');
    await expect(page.getByRole('heading', { name: /Search Verified Donors/i })).toBeVisible();
    await expect(page.getByLabel('Blood Group')).toBeVisible();
  });

  test('registration form toggles between Donor and Hospital roles', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByLabel('Blood Group')).toBeVisible();

    await page.getByRole('button', { name: /Hospital \/ Blood Bank/i }).click();
    await expect(page.getByLabel('Organization Name')).toBeVisible();
    await expect(page.getByLabel(/License \/ Registration Number/i)).toBeVisible();
  });

  test('login form validates required fields', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();
  });
});
