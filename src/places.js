// Țări și orașe pentru „De unde ești?” (formularul fanului + harta de pe ecranul mare).
// w = cât de mare e orașul (doar pentru cât de împrăștiate apar luminile pe hartă și pentru demo).

export const COUNTRIES = [
  ['RO', 'România'], ['MD', 'Moldova'], ['GB', 'Marea Britanie'], ['ES', 'Spania'], ['IT', 'Italia'],
  ['FR', 'Franța'], ['DE', 'Germania'], ['AT', 'Austria'], ['BE', 'Belgia'], ['NL', 'Olanda'],
  ['IE', 'Irlanda'], ['PT', 'Portugalia'], ['CH', 'Elveția'], ['DK', 'Danemarca'], ['SE', 'Suedia'],
  ['NO', 'Norvegia'], ['FI', 'Finlanda'], ['PL', 'Polonia'], ['CZ', 'Cehia'], ['HU', 'Ungaria'],
  ['BG', 'Bulgaria'], ['RS', 'Serbia'], ['GR', 'Grecia'], ['TR', 'Turcia'], ['UA', 'Ucraina'],
  ['IL', 'Israel'], ['AE', 'Emiratele Arabe Unite'], ['QA', 'Qatar'], ['CA', 'Canada'], ['US', 'SUA'],
  ['MX', 'Mexic'], ['BR', 'Brazilia'], ['AR', 'Argentina'], ['CO', 'Columbia'], ['CL', 'Chile'],
  ['ZA', 'Africa de Sud'], ['EG', 'Egipt'], ['NG', 'Nigeria'], ['KE', 'Kenya'], ['MA', 'Maroc'],
  ['IN', 'India'], ['SG', 'Singapore'], ['JP', 'Japonia'], ['KR', 'Coreea de Sud'], ['CN', 'China'],
  ['TH', 'Thailanda'], ['AU', 'Australia'], ['NZ', 'Noua Zeelandă'], ['IS', 'Islanda'], ['GE', 'Georgia'],
  ['KZ', 'Kazahstan'],
].map(([code, name]) => ({ code, name }));

export const countryName = (code) => COUNTRIES.find((c) => c.code === code)?.name || code;

// [nume, lon, lat, w]
const RO = [
  ['București', 26.10, 44.43, 30], ['Cluj-Napoca', 23.60, 46.77, 12], ['Iași', 27.59, 47.16, 10], ['Timișoara', 21.23, 45.75, 10],
  ['Constanța', 28.63, 44.18, 8], ['Brașov', 25.60, 45.65, 8], ['Craiova', 23.80, 44.32, 7], ['Galați', 28.05, 45.43, 6],
  ['Ploiești', 26.02, 44.94, 5], ['Oradea', 21.92, 47.07, 5], ['Brăila', 27.96, 45.27, 4], ['Arad', 21.31, 46.18, 4],
  ['Pitești', 24.87, 44.86, 4], ['Sibiu', 24.15, 45.79, 5], ['Bacău', 26.91, 46.57, 4], ['Târgu Mureș', 24.56, 46.54, 4],
  ['Baia Mare', 23.58, 47.66, 3], ['Buzău', 26.82, 45.15, 3], ['Botoșani', 26.67, 47.75, 2.5], ['Satu Mare', 22.88, 47.79, 2.5],
  ['Suceava', 26.25, 47.65, 3], ['Râmnicu Vâlcea', 24.37, 45.10, 2], ['Piatra Neamț', 26.37, 46.93, 2],
  ['Drobeta-Turnu Severin', 22.66, 44.63, 2], ['Focșani', 27.18, 45.70, 2], ['Târgu Jiu', 23.27, 45.04, 2],
  ['Tulcea', 28.80, 45.18, 1.5], ['Alba Iulia', 23.58, 46.07, 2], ['Deva', 22.90, 45.88, 2], ['Zalău', 23.06, 47.19, 1.5],
  ['Bistrița', 24.50, 47.13, 1.8], ['Reșița', 21.89, 45.30, 1.3], ['Slatina', 24.37, 44.43, 1.3], ['Vaslui', 27.73, 46.64, 1.3],
  ['Mangalia', 28.58, 43.82, 1], ['Mamaia', 28.62, 44.25, .8], ['Sfântu Gheorghe', 25.79, 45.86, 1.2], ['Miercurea Ciuc', 25.80, 46.36, 1],
  ['Giurgiu', 25.97, 43.90, 1.2], ['Alexandria', 25.33, 43.97, 1], ['Călărași', 27.33, 44.20, 1], ['Slobozia', 27.37, 44.56, 1],
  ['Hunedoara', 22.90, 45.75, 1.2], ['Sighișoara', 24.79, 46.22, .8], ['Petroșani', 23.37, 45.41, 1], ['Mediaș', 24.35, 46.16, .8],
  ['Turda', 23.78, 46.57, .9], ['Roman', 26.92, 46.92, .9], ['Târgoviște', 25.46, 44.93, 1.6], ['Lugoj', 21.90, 45.69, .7],
  ['Onești', 26.77, 46.25, .6], ['Făgăraș', 24.97, 45.84, .6], ['Caracal', 24.35, 44.11, .6], ['Pașcani', 26.72, 47.25, .6],
  ['Medgidia', 28.27, 44.25, .6],
];

// [nume, țară, lon, lat, w]
const WORLD = [
  ['Chișinău', 'MD', 28.86, 47.01, 9], ['Bălți', 'MD', 27.93, 47.76, 2],
  ['Londra', 'GB', -.13, 51.51, 12], ['Manchester', 'GB', -2.24, 53.48, 3], ['Birmingham', 'GB', -1.90, 52.49, 2.5],
  ['Madrid', 'ES', -3.70, 40.42, 8], ['Barcelona', 'ES', 2.17, 41.39, 5], ['Castellón', 'ES', -.04, 39.99, 3],
  ['Roma', 'IT', 12.50, 41.90, 8], ['Torino', 'IT', 7.69, 45.07, 6], ['Milano', 'IT', 9.19, 45.46, 6],
  ['Paris', 'FR', 2.35, 48.86, 6], ['Lyon', 'FR', 4.84, 45.76, 2],
  ['Berlin', 'DE', 13.40, 52.52, 5], ['München', 'DE', 11.58, 48.14, 6], ['Frankfurt', 'DE', 8.68, 50.11, 4], ['Stuttgart', 'DE', 9.18, 48.78, 4],
  ['Viena', 'AT', 16.37, 48.21, 5], ['Bruxelles', 'BE', 4.35, 50.85, 4], ['Amsterdam', 'NL', 4.90, 52.37, 3],
  ['Dublin', 'IE', -6.26, 53.35, 4], ['Lisabona', 'PT', -9.14, 38.72, 2], ['Zürich', 'CH', 8.54, 47.38, 2],
  ['Copenhaga', 'DK', 12.57, 55.68, 2], ['Stockholm', 'SE', 18.07, 59.33, 2], ['Oslo', 'NO', 10.75, 59.91, 1.5],
  ['Helsinki', 'FI', 24.94, 60.17, .8], ['Varșovia', 'PL', 21.01, 52.23, 1.5], ['Praga', 'CZ', 14.42, 50.08, 1.5],
  ['Budapesta', 'HU', 19.04, 47.50, 2.5], ['Sofia', 'BG', 23.32, 42.70, 2], ['Belgrad', 'RS', 20.46, 44.79, 1.5],
  ['Atena', 'GR', 23.73, 37.98, 1.5], ['Istanbul', 'TR', 28.98, 41.01, 2], ['Kiev', 'UA', 30.52, 50.45, 1],
  ['Tel Aviv', 'IL', 34.78, 32.08, 2], ['Dubai', 'AE', 55.27, 25.20, 3], ['Doha', 'QA', 51.53, 25.29, .8],
  ['Toronto', 'CA', -79.38, 43.65, 5], ['Montréal', 'CA', -73.57, 45.50, 3], ['Vancouver', 'CA', -123.12, 49.28, 1.5],
  ['New York', 'US', -74.00, 40.71, 5], ['Chicago', 'US', -87.63, 41.88, 4], ['Los Angeles', 'US', -118.24, 34.05, 3],
  ['Miami', 'US', -80.19, 25.76, 1.5], ['San Francisco', 'US', -122.42, 37.77, 1.5], ['Seattle', 'US', -122.33, 47.61, 1],
  ['Houston', 'US', -95.37, 29.76, 1], ['Washington', 'US', -77.04, 38.91, 1.2],
  ['Ciudad de México', 'MX', -99.13, 19.43, .8], ['São Paulo', 'BR', -46.63, -23.55, 1], ['Buenos Aires', 'AR', -58.38, -34.60, .8],
  ['Bogotá', 'CO', -74.07, 4.71, .4], ['Santiago', 'CL', -70.67, -33.45, .4],
  ['Cape Town', 'ZA', 18.42, -33.92, .6], ['Johannesburg', 'ZA', 28.05, -26.20, .5], ['Cairo', 'EG', 31.24, 30.04, .6],
  ['Lagos', 'NG', 3.38, 6.52, .3], ['Nairobi', 'KE', 36.82, -1.29, .3], ['Casablanca', 'MA', -7.59, 33.57, .4],
  ['Mumbai', 'IN', 72.88, 19.08, .6], ['Bangalore', 'IN', 77.59, 12.97, .5], ['Singapore', 'SG', 103.82, 1.35, 1],
  ['Tokyo', 'JP', 139.69, 35.69, 1.2], ['Seul', 'KR', 126.98, 37.57, .6], ['Shanghai', 'CN', 121.47, 31.23, .6],
  ['Beijing', 'CN', 116.41, 39.90, .4], ['Hong Kong', 'CN', 114.17, 22.32, .5], ['Bangkok', 'TH', 100.50, 13.76, .5],
  ['Sydney', 'AU', 151.21, -33.87, 1.5], ['Melbourne', 'AU', 144.96, -37.81, 1.2], ['Auckland', 'NZ', 174.76, -36.85, .5],
  ['Reykjavík', 'IS', -21.94, 64.15, .3], ['Tbilisi', 'GE', 44.79, 41.72, .3], ['Almaty', 'KZ', 76.89, 43.24, .2],
];

// Cheia unui oraș în contoare: „ro-bucuresti”, „gb-londra” (fără diacritice, fără puncte)
export function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
export const placeKey = (country, city) => `${country.toLowerCase()}-${slug(city)}`;

export const PLACES = [
  ...RO.map(([name, lon, lat, w]) => ({ name, country: 'RO', lon, lat, w })),
  ...WORLD.map(([name, country, lon, lat, w]) => ({ name, country, lon, lat, w })),
].map((p) => ({ ...p, key: placeKey(p.country, p.name) }));

export const PLACE_BY_KEY = Object.fromEntries(PLACES.map((p) => [p.key, p]));

export function placesIn(country) {
  return PLACES.filter((p) => p.country === country).sort((a, b) => a.name.localeCompare(b.name, 'ro'));
}

// Căutare după nume (fanii mai vechi au salvat doar numele orașului)
export function findPlace(name, country) {
  if (!name) return null;
  return PLACES.find((p) => p.name === name && (!country || p.country === country)) || null;
}
