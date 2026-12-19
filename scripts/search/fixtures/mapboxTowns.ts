/**
 * Hand-written answers in the shape of Mapbox's Geocoding v6 forward search
 * (types place and locality), for the towns the harness types. Written from
 * memory of which towns share a name, not copied from Mapbox, so the order and
 * the choice of towns are a guess.
 */
type Town = [name: string, state: string, stateName: string, lon: number, lat: number, country?: string];

const DENVER: Town[] = [
  ['Denver', 'CO', 'Colorado', -104.9849, 39.7392], ['Denver', 'PA', 'Pennsylvania', -76.1372, 40.2332],
  ['Denver', 'NC', 'North Carolina', -81.0298, 35.5315], ['Denver City', 'TX', 'Texas', -102.8291, 32.9645],
  ['Denver', 'IA', 'Iowa', -92.3374, 42.6714],
];
const BOULDER: Town[] = [
  ['Boulder', 'CO', 'Colorado', -105.2705, 40.015], ['Boulder City', 'NV', 'Nevada', -114.8325, 35.9786],
  ['Boulder Creek', 'CA', 'California', -122.1222, 37.1261], ['Boulder', 'MT', 'Montana', -112.1208, 46.2366],
  ['Boulder', 'UT', 'Utah', -111.4254, 37.9044],
];
const ATLANTA: Town[] = [
  ['Atlanta', 'GA', 'Georgia', -84.3903, 33.749], ['Atlanta', 'TX', 'Texas', -94.1644, 33.1137],
  ['Atlanta', 'MI', 'Michigan', -84.1439, 45.0053], ['Atlanta', 'IL', 'Illinois', -89.2331, 40.2595],
  ['Atlantic City', 'NJ', 'New Jersey', -74.4229, 39.3643],
];
const SEATTLE: Town[] = [['Seattle', 'WA', 'Washington', -122.3301, 47.6038]];
const TOWNS: Record<string, Town[]> = {
  denver: DENVER,
  'denver co': DENVER.slice(0, 1),
  // If Mapbox corrects the spelling, which only the real service can tell.
  dnever: DENVER.slice(0, 3),
  boulder: BOULDER,
  'boulder co': BOULDER.slice(0, 1),
  atlanta: ATLANTA,
  seattle: SEATTLE,
  dahlonega: [['Dahlonega', 'GA', 'Georgia', -83.9849, 34.5326]],
  anchorage: [['Anchorage', 'AK', 'Alaska', -149.8944, 61.2163], ['Anchorage', 'KY', 'Kentucky', -85.5333, 38.2667]],
  ames: [
    ['Ames', 'IA', 'Iowa', -93.6199, 42.0268], ['Amesbury', 'MA', 'Massachusetts', -70.9301, 42.8584],
    ['Ames', 'OK', 'Oklahoma', -98.1856, 36.2462], ['Ames', 'TX', 'Texas', -94.7438, 30.0527],
  ],
  zion: [
    ['Zion', 'IL', 'Illinois', -87.8329, 42.4461], ['Zionsville', 'IN', 'Indiana', -86.2619, 39.9509],
    ['Zion', 'PA', 'Pennsylvania', -77.6839, 40.9142], ['Zion Grove', 'PA', 'Pennsylvania', -76.2163, 40.9084],
  ],
  'stone mountain': [['Stone Mountain', 'GA', 'Georgia', -84.1702, 33.8082]],
  'twin falls': [['Twin Falls', 'ID', 'Idaho', -114.4609, 42.563]],
  'bear peak': [],
  'mount si': [['Mount Sinai', 'NY', 'New York', -73.0296, 40.9471], ['Mount Sidney', 'VA', 'Virginia', -78.9767, 38.2571]],
  'angels landing': [],
  'longs peak': [],
  creek: [['Creekside', 'KY', 'Kentucky', -85.5711, 38.2898]],
  denv: DENVER.slice(0, 4),
  boul: BOULDER,
  phoenix: [['Phoenix', 'AZ', 'Arizona', -112.0741, 33.4484], ['Phoenix', 'NY', 'New York', -76.3008, 43.2312], ['Phoenix', 'OR', 'Oregon', -122.8181, 42.2754]],
  'salt lake city': [['Salt Lake City', 'UT', 'Utah', -111.8911, 40.7608]],
  moab: [['Moab', 'UT', 'Utah', -109.5498, 38.5733]],
  mount: [['Mount Vernon', 'NY', 'New York', -73.8371, 40.9126], ['Mount Pleasant', 'SC', 'South Carolina', -79.8626, 32.8323]],
  // A guess that Mapbox reads "mt" as "mount".
  'mt si': [['Mount Sinai', 'NY', 'New York', -73.0296, 40.9471], ['Mount Sidney', 'VA', 'Virginia', -78.9767, 38.2571]],
  'mt washington': [['Mount Washington', 'KY', 'Kentucky', -85.5458, 38.0501], ['Mount Washington', 'MA', 'Massachusetts', -73.4693, 42.0995]],
  'stone mtn': [['Stone Mountain', 'GA', 'Georgia', -84.1702, 33.8082]],
  'helena mt': [['Helena', 'MT', 'Montana', -112.0391, 46.5891]],
  'los angeles': [['Los Angeles', 'CA', 'California', -118.2428, 34.0537], ['Los Angeles', 'TX', 'Texas', -98.9253, 28.4614]],
  'baton rouge la': [['Baton Rouge', 'LA', 'Louisiana', -91.1871, 30.4515]],
  asheville: [['Asheville', 'NC', 'North Carolina', -82.5515, 35.5951]],
  'mount washington': [['Mount Washington', 'KY', 'Kentucky', -85.5458, 38.0501], ['Mount Washington', 'MA', 'Massachusetts', -73.4693, 42.0995]],
  morrison: [['Morrison', 'CO', 'Colorado', -105.1911, 39.6536], ['Morrison', 'IL', 'Illinois', -89.9651, 41.8098]],
  georgia: [['Georgiana', 'AL', 'Alabama', -86.742, 31.6371], ['Georgia', 'VT', 'Vermont', -73.1226, 44.7281]],
  colorado: [
    ['Colorado Springs', 'CO', 'Colorado', -104.8253, 38.8339], ['Colorado City', 'TX', 'Texas', -100.8646, 32.3882],
    ['Colorado City', 'AZ', 'Arizona', -112.9758, 36.9903],
  ],
  co: [['Columbus', 'OH', 'Ohio', -82.9988, 39.9612], ['Colorado Springs', 'CO', 'Colorado', -104.8253, 38.8339]],
  portland: [
    ['Portland', 'OR', 'Oregon', -122.6742, 45.5202], ['Portland', 'ME', 'Maine', -70.2548, 43.6573],
    ['Portland', 'TN', 'Tennessee', -86.5164, 36.5817], ['Portland', 'TX', 'Texas', -97.3239, 27.8772],
    ['Portland', 'Victoria', 'Victoria', 141.6042, -38.3441, 'AU'],
  ],
};

export function mapboxAnswer(q: string): unknown {
  const towns = TOWNS[q.toLowerCase()];
  if (!towns) return null;
  return {
    type: 'FeatureCollection',
    features: towns.map(([name, state, stateName, longitude, latitude, country = 'US']) => ({
      type: 'Feature',
      id: `fixture.${name}.${state}`,
      geometry: { type: 'Point', coordinates: [longitude, latitude] },
      properties: {
        mapbox_id: `fixture.${name}.${state}`,
        feature_type: 'place',
        name,
        name_preferred: name,
        place_formatted: `${stateName}, ${country === 'US' ? 'United States' : country}`,
        coordinates: { longitude, latitude },
        context: {
          region: { name: stateName, region_code: state, region_code_full: `${country}-${state}` },
          country: { country_code: country },
        },
      },
    })),
  };
}
