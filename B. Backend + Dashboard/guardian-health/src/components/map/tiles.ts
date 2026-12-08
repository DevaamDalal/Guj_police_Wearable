// OpenStreetMap's standard tiles need no API key. They top out at zoom 19 and,
// unlike the provider this replaced, serve no @2x retina variant — so no {r} in the URL.
export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const OSM_MAX_ZOOM = 19;
