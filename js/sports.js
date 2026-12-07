/* Maps the many activity-type spellings (Strava, Garmin, GPX/TCX) onto a small set of sports. */
(function (R) {
  'use strict';

  // Order matters: the first matching rule wins.
  const SPORTS = [
    { key: 'skate', label: 'Skating', emoji: '⛸️', distance: true, re: /skat/ },
    { key: 'snowboard', label: 'Snowboarding', emoji: '🏂', distance: true, re: /snowboard/ },
    { key: 'ski', label: 'Skiing', emoji: '⛷️', distance: true, re: /\bski(s|ing)?\b|nordic|alpine|backcountry/ },
    { key: 'row', label: 'Rowing', emoji: '🚣', distance: true, re: /\brow(ing)?\b|rower/ },
    { key: 'paddle', label: 'Paddling', emoji: '🛶', distance: true, re: /kayak|canoe|paddl|sup\b/ },
    { key: 'surf', label: 'Surfing', emoji: '🏄', distance: false, re: /surf|kite|windsurf/ },
    { key: 'swim', label: 'Swimming', emoji: '🏊', distance: true, re: /swim/ },
    { key: 'run', label: 'Running', emoji: '🏃', distance: true, re: /run|jog/ },
    { key: 'ride', label: 'Cycling', emoji: '🚴', distance: true, re: /ride|cycl|bik(e|ing)|velo|spin/ },
    { key: 'hike', label: 'Hiking', emoji: '🥾', distance: true, re: /hik|snowshoe|trek|mountaineer/ },
    { key: 'walk', label: 'Walking', emoji: '🚶', distance: true, re: /walk/ },
    { key: 'climb', label: 'Climbing', emoji: '🧗', distance: false, re: /climb|boulder/ },
    { key: 'strength', label: 'Strength', emoji: '🏋️', distance: false, re: /weight|strength|crossfit|lift/ },
    { key: 'yoga', label: 'Yoga & Pilates', emoji: '🧘', distance: false, re: /yoga|pilates|stretch|mobility|breath/ },
    { key: 'racket', label: 'Racket sports', emoji: '🎾', distance: false, re: /tennis|padel|pickle|badminton|squash|racquet/ },
    { key: 'team', label: 'Team sports', emoji: '⚽', distance: false, re: /soccer|football|basketball|volleyball|hockey|rugby|handball|cricket/ },
    { key: 'golf', label: 'Golf', emoji: '⛳', distance: false, re: /golf/ },
    { key: 'cardio', label: 'Cardio', emoji: '❤️‍🔥', distance: false, re: /hiit|elliptical|stair|cardio|aerobic|dance|zumba|jump/ },
  ];
  const WORKOUT = { key: 'workout', label: 'Workouts', emoji: '💪', distance: false };

  // GPX files exported by Strava use numeric codes for the activity type.
  const GPX_CODES = { 1: 'ride', 2: 'ski', 4: 'hike', 9: 'run', 10: 'walk', 16: 'swim', 29: 'workout' };

  const byKey = {};
  SPORTS.concat([WORKOUT]).forEach((s) => { byKey[s.key] = s; });

  R.sportFor = (rawType) => {
    const t = String(rawType || '').trim();
    if (/^\d+$/.test(t) && GPX_CODES[t]) return byKey[GPX_CODES[t]];
    // Split CamelCase ("TrailRun") and snake_case ("trail_running") before matching.
    const s = t.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
    for (const sp of SPORTS) if (sp.re.test(s)) return sp;
    return WORKOUT;
  };
  R.sportByKey = (k) => byKey[k] || WORKOUT;
})(window.Recap);
