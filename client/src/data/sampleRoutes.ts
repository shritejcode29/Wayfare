import type { ExplorePlace } from '../types/route.ts';

export const EXPLORE_ALONG_THE_WAY: ExplorePlace[] = [
  {
    id: 'powai-lake',
    name: 'Powai Lake Promenade',
    category: 'Lake',
    note: 'Scenic lakeside walk 5 min before the IIT Bombay gate.',
    detourMin: 15,
    lat: 19.1269,
    lng: 72.9046,
  },
  {
    id: 'hiranandani-galleria',
    name: 'Hiranandani Food & Coffee Stop',
    category: 'Food stop',
    note: 'Quick breakfast and espresso cafés along Powai Plaza.',
    detourMin: 20,
    lat: 19.1186,
    lng: 72.9112,
  },
  {
    id: 'sameer-hill-viewpoint',
    name: 'Sameer Hill Viewpoint',
    category: 'Viewpoint',
    note: 'Green campus ridge overlooking Powai and Vihar lakes.',
    detourMin: 25,
    lat: 19.1319,
    lng: 72.9182,
  },
];
