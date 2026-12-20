import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth.ts';
import { apiRequest } from '../lib/api.ts';

interface SavedPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  googlePlaceId?: string;
  category: string;
}

interface PlaceForm {
  name: string;
  lat: string;
  lng: string;
  googlePlaceId: string;
  category: string;
}

const EMPTY_FORM: PlaceForm = { name: '', lat: '', lng: '', googlePlaceId: '', category: 'other' };

export default function SavedPlacesPage() {
  const { refreshUser } = useAuth();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPlaces = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ places: SavedPlace[] }>('/api/places/saved');
      setPlaces(data.places);
      setError(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'Unable to load saved places.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlaces();
  }, [loadPlaces]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const payload = {
      name: form.name,
      lat: Number(form.lat),
      lng: Number(form.lng),
      googlePlaceId: form.googlePlaceId || undefined,
      category: form.category,
    };
    try {
      const path = editingId ? `/api/places/saved/${editingId}` : '/api/places/saved';
      const data = await apiRequest<{ place: SavedPlace }>(path, {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      setPlaces((current) =>
        editingId
          ? current.map((place) => (place.id === editingId ? data.place : place))
          : [data.place, ...current],
      );
      setForm(EMPTY_FORM);
      setEditingId(null);
      await refreshUser();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save place.');
    }
  };

  const editPlace = (place: SavedPlace) => {
    setEditingId(place.id);
    setForm({
      name: place.name,
      lat: String(place.lat),
      lng: String(place.lng),
      googlePlaceId: place.googlePlaceId ?? '',
      category: place.category,
    });
  };

  const deletePlace = async (id: string) => {
    try {
      await apiRequest<{ message: string }>(`/api/places/saved/${id}`, { method: 'DELETE' });
      setPlaces((current) => current.filter((place) => place.id !== id));
      await refreshUser();
      if (editingId === id) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete place.');
    }
  };

  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-5">
      <section className="lg:col-span-2">
        <p className="text-sm font-medium text-wayfare-teal">Personal places</p>
        <h1 className="text-3xl font-bold text-wayfare-text">Saved places</h1>
        <p className="mt-1 text-sm text-wayfare-textSecondary">
          Keep your own place list for future trip plans.
        </p>
        <form
          onSubmit={(event) => void submit(event)}
          className="mt-5 space-y-3 rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-5"
        >
          <label className="block text-xs text-wayfare-textSecondary">
            Place name
            <input
              required
              maxLength={200}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-wayfare-textSecondary">
              Latitude
              <input
                required
                type="number"
                min="-90"
                max="90"
                step="any"
                value={form.lat}
                onChange={(event) => setForm({ ...form, lat: event.target.value })}
                className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
              />
            </label>
            <label className="text-xs text-wayfare-textSecondary">
              Longitude
              <input
                required
                type="number"
                min="-180"
                max="180"
                step="any"
                value={form.lng}
                onChange={(event) => setForm({ ...form, lng: event.target.value })}
                className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
              />
            </label>
          </div>
          <label className="block text-xs text-wayfare-textSecondary">
            Category
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
            >
              {[
                'origin',
                'destination',
                'transit',
                'viewpoint',
                'food',
                'lake',
                'landmark',
                'other',
              ].map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-wayfare-textSecondary">
            Google Place ID (optional)
            <input
              maxLength={255}
              value={form.googlePlaceId}
              onChange={(event) => setForm({ ...form, googlePlaceId: event.target.value })}
              className="mt-1 min-h-touch w-full rounded-input border border-wayfare-border px-3 text-sm text-wayfare-text"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-wayfare-amberText">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-touch rounded-input bg-wayfare-teal px-4 text-sm text-white"
            >
              {editingId ? 'Save changes' : 'Save place'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                }}
                className="min-h-touch rounded-input border border-wayfare-border px-4 text-sm"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3 lg:col-span-3">
        <h2 className="text-lg font-semibold text-wayfare-text">Your places</h2>
        {loading ? (
          <p className="text-sm text-wayfare-textSecondary">Loading places…</p>
        ) : places.length === 0 ? (
          <p className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6 text-sm text-wayfare-textSecondary">
            No saved places yet.
          </p>
        ) : (
          places.map((place) => (
            <article
              key={place.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-4"
            >
              <div>
                <h3 className="font-semibold text-wayfare-text">{place.name}</h3>
                <p className="text-xs text-wayfare-textSecondary">
                  {place.category} · {place.lat}, {place.lng}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => editPlace(place)}
                  className="min-h-touch rounded-input border border-wayfare-border px-3 text-sm"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void deletePlace(place.id)}
                  className="min-h-touch rounded-input border border-red-200 px-3 text-sm text-red-700"
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
