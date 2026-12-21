import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PickedPlace, TripSearchParams } from '../types/tripSearch.ts';
import SearchBar from './SearchBar.tsx';

interface MockPickerProps {
  label: 'From' | 'To';
  onPick: (place: PickedPlace) => void;
  onClose: () => void;
}

vi.mock('./MapPinPicker.tsx', () => ({
  default: ({ label, onPick, onClose }: MockPickerProps) => (
    <div data-testid={`${label.toLowerCase()}-map-picker`}>
      <button
        type="button"
        onClick={() =>
          onPick({
            name: `${label} pin`,
            address: 'Maharashtra, India',
            lat: 18.5,
            lng: 73.8,
          })
        }
      >
        Choose {label} pin
      </button>
      <button type="button" onClick={onClose}>
        Close {label} map
      </button>
    </div>
  ),
}));

const emptyValues: TripSearchParams = {
  from: { name: '', lat: null, lng: null },
  to: { name: '', lat: null, lng: null },
  date: '2027-01-12',
  departureTime: '08:00',
  travellers: 2,
  budget: 1000,
};

const chosenValues: TripSearchParams = {
  ...emptyValues,
  from: { name: 'Pune', address: 'Pune, Maharashtra, India', lat: 18.52, lng: 73.85 },
  to: { name: 'IIT Bombay', address: 'Powai, Mumbai, Maharashtra, India', lat: 19.13, lng: 72.91 },
};

describe('SearchBar', () => {
  afterEach(() => {
    cleanup();
  });

  it('blocks submission until both places have been selected', () => {
    const onSearch = vi.fn();
    render(<SearchBar initialValues={emptyValues} loading={false} onSearch={onSearch} />);

    fireEvent.click(screen.getByRole('button', { name: 'Compare routes' }));

    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose both a From and To place using search results or map pins.',
    );
  });

  it('opens the selected picker, applies its pin, and can close the other picker', () => {
    render(<SearchBar initialValues={emptyValues} loading={false} onSearch={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pin From on map' }));
    expect(screen.getByTestId('from-map-picker')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Choose From pin' }));

    expect(screen.queryByTestId('from-map-picker')).not.toBeInTheDocument();
    expect(screen.getByLabelText('From')).toHaveValue('From pin');
    expect(screen.getByRole('status')).toHaveTextContent('Maharashtra, India');

    fireEvent.click(screen.getByRole('button', { name: 'Pin To on map' }));
    expect(screen.getByTestId('to-map-picker')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close To map' }));
    expect(screen.queryByTestId('to-map-picker')).not.toBeInTheDocument();
  });

  it('submits the selected place details', () => {
    const onSearch = vi.fn();
    render(<SearchBar initialValues={chosenValues} loading={false} onSearch={onSearch} />);

    fireEvent.click(screen.getByRole('button', { name: 'Compare routes' }));

    expect(onSearch).toHaveBeenCalledWith(chosenValues);
  });
});
