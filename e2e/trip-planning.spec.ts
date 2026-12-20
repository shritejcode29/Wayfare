import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const route = {
  legs: [
    {
      mode: 'train',
      fromPlace: { name: 'Pune', lat: 18.5204, lng: 73.8567, category: 'origin' },
      toPlace: { name: 'IIT Bombay', lat: 19.1334, lng: 72.9133, category: 'destination' },
      distanceKm: 150,
      durationMin: 180,
      fareMin: 200,
      fareMax: 400,
      comfortScore: 4,
      switchableModes: ['bus'],
    },
  ],
  totalDurationMin: 180,
  totalFareMin: 200,
  totalFareMax: 400,
  changes: 0,
  labels: ['Recommended', 'Within your budget'],
  comfortScoreAvg: 4,
  fareLabel: 'approx.',
  withinBudget: true,
  recommendationScore: 9000,
};

test('searches, switches a route leg, and saves an authenticated trip', async ({ page }) => {
  let submittedTrip: Record<string, unknown> | undefined;
  await page.route('**/api/**', async (request) => {
    const url = new URL(request.request().url());
    if (url.pathname === '/api/geocode/search') {
      const query = url.searchParams.get('q')?.toLowerCase() ?? '';
      const isPune = query.includes('pune');
      await request.fulfill({
        json: {
          results: [
            {
              id: isPune ? 'osm:pune' : 'osm:iit-bombay',
              name: isPune ? 'Pune' : 'IIT Bombay',
              address: isPune ? 'Pune, Maharashtra, India' : 'Powai, Mumbai, Maharashtra, India',
              lat: isPune ? 18.52 : 19.13,
              lng: isPune ? 73.85 : 72.91,
            },
          ],
        },
      });
      return;
    }
    if (url.pathname === '/api/auth/me') {
      await request.fulfill({
        json: {
          user: {
            id: 'test-user',
            name: 'Test Traveller',
            email: 'traveller@example.com',
            savedPlaces: [],
          },
        },
      });
      return;
    }
    if (url.pathname === '/api/auth/refresh') {
      await request.fulfill({ status: 401, json: { error: { code: 'UNAUTHORIZED' } } });
      return;
    }
    if (url.pathname === '/api/routes/search') {
      await request.fulfill({
        json: {
          routes: [route],
          bestWithinBudget: route,
          meta: { fareLabel: 'approx.', travellers: 2, budget: 1000, currency: 'INR' },
        },
      });
      return;
    }
    if (url.pathname === '/api/routes/recalculate') {
      const body = request.request().postDataJSON() as {
        route: typeof route;
        newMode: string;
      };
      const updatedRoute = {
        ...body.route,
        legs: body.route.legs.map((leg) =>
          leg.mode === body.newMode
            ? leg
            : {
                ...leg,
                mode: body.newMode,
                fareMin: 250,
                fareMax: 450,
              },
        ),
        totalFareMin: 250,
        totalFareMax: 450,
      };
      await request.fulfill({
        json: {
          route: updatedRoute,
          budgetWarning: false,
          fareLabel: 'approx.',
          estimatedTotal: {
            min: 500,
            max: 900,
            perPersonMin: 250,
            perPersonMax: 450,
            currency: 'INR',
            isApprox: true,
          },
        },
      });
      return;
    }
    if (url.pathname === '/api/trips' && request.request().method() === 'POST') {
      submittedTrip = request.request().postDataJSON() as Record<string, unknown>;
      await request.fulfill({
        status: 201,
        json: { trip: { _id: 'saved-trip', shareToken: 'a'.repeat(48) } },
      });
      return;
    }
    await request.continue();
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Pin your exact destination/ })).toBeVisible();
  await page.getByLabel('From').fill('Pune');
  await page.getByRole('option', { name: /Pune, Maharashtra, India/ }).click();
  await page.getByLabel('To').fill('IIT Bombay');
  await page.getByRole('option', { name: /IIT Bombay/ }).click();
  await page.getByRole('button', { name: 'Compare routes' }).click();
  await expect(page.getByRole('heading', { name: 'Train' })).toBeVisible();
  await page.getByRole('button', { name: 'Bus', exact: true }).click();
  await expect(page.getByText('bus:', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save trip' }).click();
  await expect(page.getByRole('status')).toContainText('Trip saved');
  expect(submittedTrip).toBeDefined();
  expect((submittedTrip?.selectedRoute as { legs: Array<{ mode: string }> }).legs[0]?.mode).toBe(
    'bus',
  );

  const screenshotPath = resolve('docs/screenshots/trip-planner.png');
  await mkdir(dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });
});
