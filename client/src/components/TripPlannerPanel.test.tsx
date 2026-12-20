import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../context/useAuth.ts';
import { apiRequest } from '../lib/api.ts';
import type { ScoredRoute } from '../types/route.ts';
import TripPlannerPanel from './TripPlannerPanel.tsx';

vi.mock('../lib/api.ts', () => ({ apiRequest: vi.fn() }));

const route: ScoredRoute = {
  legs: [
    {
      mode: 'train',
      fromPlace: { name: 'Pune', lat: 18.52, lng: 73.85, category: 'origin' },
      toPlace: { name: 'IIT Bombay', lat: 19.13, lng: 72.91, category: 'destination' },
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
  labels: ['Recommended'],
  comfortScoreAvg: 4,
  fareLabel: 'approx.',
  withinBudget: true,
  recommendationScore: 9000,
};

describe('TripPlannerPanel', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockResolvedValue({ trip: { _id: 'trip-1' } });
  });

  it('shows group fare estimates and persists route, day and places to the trips API', async () => {
    const place = {
      id: 'lake-1',
      name: 'Powai Lake',
      category: 'lake',
      lat: 19.1269,
      lng: 72.9046,
    };
    render(
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            user: {
              id: 'user-1',
              name: 'Aarav',
              email: 'aarav@example.com',
              savedPlaces: [],
            },
            loading: false,
            login: vi.fn(),
            register: vi.fn(),
            logout: vi.fn(),
            refreshUser: vi.fn(),
          }}
        >
          <TripPlannerPanel
            fromName="Pune"
            toName="IIT Bombay"
            date="2027-01-12"
            travellers={2}
            budget={1000}
            selectedRoute={route}
            addedPlaces={[place]}
            onRemovePlace={vi.fn()}
          />
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.getByText('approx. ₹400–₹800')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Assign Powai Lake to day'));
    fireEvent.change(screen.getByLabelText('Assign Powai Lake to day'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save trip' }));

    await waitFor(() => expect(apiRequest).toHaveBeenCalledOnce());
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/trips',
      expect.objectContaining({ method: 'POST' }),
    );
    const payload = JSON.parse(String(vi.mocked(apiRequest).mock.calls[0]?.[1]?.body));
    expect(payload.routeDay).toBe(1);
    expect(payload.itinerary[0].places[0]).toMatchObject({
      name: 'Powai Lake',
      category: 'lake',
    });
    expect(await screen.findByText(/Trip saved/)).toBeInTheDocument();
  });
});
