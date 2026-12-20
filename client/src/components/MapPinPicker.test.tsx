import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reverseGeocode } from '../lib/geocode.ts';
import MapPinPicker from './MapPinPicker.tsx';

const mapMock = vi.hoisted(() => ({
  onClick: null as ((event: { latlng: { lat: number; lng: number } }) => void) | null,
}));

vi.mock('leaflet', () => ({ divIcon: vi.fn(() => ({})) }));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children, center }: { children: ReactNode; center: [number, number] }) => (
    <div data-testid="map-container" data-center={center.join(',')}>
      <button
        type="button"
        data-testid="map-click"
        onClick={() => mapMock.onClick?.({ latlng: { lat: 19.2, lng: 75.7 } })}
      >
        Map surface
      </button>
      {children}
    </div>
  ),
  Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TileLayer: ({ attribution }: { attribution: string }) => (
    <span data-testid="map-attribution">{attribution}</span>
  ),
  useMapEvents: (handlers: {
    click: (event: { latlng: { lat: number; lng: number } }) => void;
  }) => {
    mapMock.onClick = handlers.click;
    return null;
  },
}));
vi.mock('../lib/geocode.ts', () => ({
  searchPlaces: vi.fn(),
  reverseGeocode: vi.fn(),
}));

describe('MapPinPicker', () => {
  beforeEach(() => {
    mapMock.onClick = null;
    vi.mocked(reverseGeocode).mockReset();
  });

  it('starts centered on Maharashtra, shows OSM attribution, and reverse-geocodes map clicks', async () => {
    vi.mocked(reverseGeocode).mockResolvedValue({
      id: 'reverse:19.20000,75.70000',
      name: 'Selected town',
      address: 'Maharashtra, India',
      lat: 19.2,
      lng: 75.7,
    });
    const onPick = vi.fn();
    render(
      <MapPinPicker
        label="From"
        value={{ name: '', lat: null, lng: null }}
        onPick={onPick}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId('map-container')).toHaveAttribute('data-center', '19.7515,75.7139');
    expect(screen.getByTestId('map-attribution')).toHaveTextContent('© OpenStreetMap contributors');
    fireEvent.click(screen.getByTestId('map-click'));

    await waitFor(() => {
      expect(reverseGeocode).toHaveBeenCalledWith(19.2, 75.7, expect.any(AbortSignal));
      expect(onPick).toHaveBeenCalledWith({
        name: 'Selected town',
        address: 'Maharashtra, India',
        lat: 19.2,
        lng: 75.7,
      });
    });
    expect(screen.queryByText(/19\.2|75\.7/)).not.toBeInTheDocument();
  });
});
