import { useEffect, useState } from 'react';
import { loadGeo } from '../lib/geo.js';

/** Map data, loaded the first time something needs it. status: 'loading' | 'ready' | 'failed' */
export function useGeo() {
  const [geo, setGeo] = useState({ status: 'loading', gazetteer: null, outlines: null });
  useEffect(() => {
    let live = true;
    loadGeo(import.meta.env.BASE_URL).then(
      (data) => live && setGeo({ status: 'ready', ...data }),
      () => live && setGeo({ status: 'failed', gazetteer: null, outlines: null }),
    );
    return () => {
      live = false;
    };
  }, []);
  return geo;
}
