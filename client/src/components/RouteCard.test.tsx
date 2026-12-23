import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ScoredRoute } from '../types/route.ts';
import RouteCard from './RouteCard.tsx';

describe('RouteCard timetable confidence', () => {
  it('shows unverified departures with an orange Unverified badge, never Scheduled', () => {
    const route: ScoredRoute = {
      legs: [
        {
          mode: 'train',
          fromPlace: { name: 'Pune Station', lat: 18.52, lng: 73.85, category: 'transit' },
          toPlace: { name: 'Nashik Station', lat: 19.99, lng: 73.78, category: 'transit' },
          distanceKm: 164,
          durationMin: 225,
          fareMin: 200,
          fareMax: 400,
          comfortScore: 4,
          switchableModes: [],
          dataConfidence: 'unverified',
          scheduledDepartureAt: '2027-01-12T03:45:00.000Z',
          scheduledArrivalAt: '2027-01-12T07:30:00.000Z',
        },
      ],
      totalDurationMin: 225,
      totalFareMin: 200,
      totalFareMax: 400,
      changes: 0,
      labels: ['Recommended'],
      comfortScoreAvg: 4,
      fareLabel: 'approx.',
      withinBudget: true,
      recommendationScore: 100,
    };

    render(
      <RouteCard
        route={route}
        isSelected={false}
        recalculatingLegIndex={null}
        onSelect={vi.fn()}
        onSwitchLeg={vi.fn()}
      />,
    );

    expect(screen.getByText('Unverified')).toHaveClass('bg-orange-100', 'text-orange-800');
    expect(screen.queryByText('Scheduled')).not.toBeInTheDocument();
    expect(screen.getByText(/Departs .* arrives/)).toBeInTheDocument();
  });
});
