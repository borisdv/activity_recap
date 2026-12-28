import { useMemo } from 'react';
import { collectPlaces } from '../lib/places.js';
import { useGeo } from './useGeo.js';

/** Places of the given activities, on the map as soon as the map data is there. */
export function usePlaces(activities, hideIndoor) {
  const geo = useGeo();
  const result = useMemo(
    () => collectPlaces(activities, { hideIndoor, gazetteer: geo.gazetteer }),
    [activities, hideIndoor, geo.gazetteer],
  );
  return { ...result, status: geo.status, outlines: geo.outlines };
}
