import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { searchPlaces } from '../lib/geocode.ts';
import type { PickedPlace } from '../types/tripSearch.ts';
import PlaceAutocompleteInput from './PlaceAutocompleteInput.tsx';

vi.mock('../lib/geocode.ts', () => ({
  searchPlaces: vi.fn(),
  reverseGeocode: vi.fn(),
}));

describe('PlaceAutocompleteInput', () => {
  beforeEach(() => {
    vi.mocked(searchPlaces).mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('debounces Photon suggestions and shows the chosen place without coordinates', async () => {
    vi.useFakeTimers();
    vi.mocked(searchPlaces).mockResolvedValue([
      {
        id: 'osm:1',
        name: 'Pune',
        address: 'Pune, Maharashtra, India',
        lat: 18.52,
        lng: 73.85,
      },
    ]);
    const onChange = vi.fn<(place: PickedPlace) => void>();
    function ControlledInput() {
      const [value, setValue] = useState<PickedPlace>({ name: '', lat: null, lng: null });
      return (
        <PlaceAutocompleteInput
          label="From"
          placeholder="Starting place"
          value={value}
          onChange={(place) => {
            onChange(place);
            setValue(place);
          }}
        />
      );
    }
    render(<ControlledInput />);

    fireEvent.change(screen.getByLabelText('From'), { target: { value: 'Pune' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(349);
    });
    expect(searchPlaces).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(searchPlaces).toHaveBeenCalledWith('Pune', expect.any(AbortSignal));
    fireEvent.click(screen.getByRole('option', { name: 'Pune, Pune, Maharashtra, India' }));

    expect(onChange).toHaveBeenCalledWith({
      name: 'Pune',
      address: 'Pune, Maharashtra, India',
      lat: 18.52,
      lng: 73.85,
    });
    expect(screen.queryByText(/18\.52|73\.85/)).not.toBeInTheDocument();
  });
});
