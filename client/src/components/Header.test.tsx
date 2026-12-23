import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header.tsx';

vi.mock('../context/useAuth.ts', () => ({
  useAuth: () => ({ user: null, loading: false, logout: vi.fn() }),
}));

describe('Header branding', () => {
  afterEach(() => cleanup());

  it('shows the separate compass mark and correctly spelled Wayfare wordmark', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );

    const brandLink = screen.getByRole('link', { name: 'Wayfare home' });
    expect(brandLink).toHaveTextContent('Wayfare');
    expect(brandLink.querySelector('img')).toHaveAttribute('src', '/wayfare-mark.png');
    expect(brandLink.querySelector('img')).toHaveAttribute('alt', '');
  });
});
