export type City = { name: string; lat: number; lon: number }

/** Moroccan cities the map knows: name, latitude, longitude, then other spellings. Source: GeoNames. */
const CITY_LIST: [string, number, number, ...string[]][] = [
  ['Agadir', 30.42, -9.6, 'أكادير'],
  ['Ait Melloul', 30.34, -9.5],
  ['Al Hoceima', 35.25, -3.94, 'Hoceima', 'الحسيمة'],
  ['Asilah', 35.47, -6.03, 'Assilah'],
  ['Azemmour', 33.29, -8.34],
  ['Azrou', 33.43, -5.22],
  ['Beni Mellal', 32.34, -6.35, 'بني ملال'],
  ['Benguerir', 32.24, -7.95, 'Ben Guerir'],
  ['Berkane', 34.92, -2.32],
  ['Berrechid', 33.27, -7.59],
  ['Boujdour', 26.13, -14.49],
  ['Bouznika', 33.79, -7.16],
  ['Casablanca', 33.59, -7.61, 'Casa', 'Dar el Beida', 'الدار البيضاء'],
  ['Chefchaouen', 35.17, -5.26, 'Chaouen'],
  ['Chichaoua', 31.54, -8.76],
  ['Dakhla', 23.68, -15.96, 'الداخلة'],
  ['El Jadida', 33.26, -8.51, 'Jadida', 'الجديدة'],
  ['El Kelaa des Sraghna', 32.05, -7.41, 'Kelaa des Sraghna'],
  ['Errachidia', 31.93, -4.43, 'Er Rachidia'],
  ['Essaouira', 31.51, -9.77, 'الصويرة'],
  ['Fes', 34.03, -5, 'Fez', 'فاس'],
  ['Fnideq', 35.85, -5.36],
  ['Guelmim', 28.99, -10.06],
  ['Guercif', 34.23, -3.35],
  ['Ifrane', 33.53, -5.11],
  ['Inezgane', 30.36, -9.54],
  ['Kenitra', 34.26, -6.58, 'القنيطرة'],
  ['Khemisset', 33.82, -6.07],
  ['Khenifra', 32.93, -5.66],
  ['Khouribga', 32.88, -6.91, 'خريبكة'],
  ['Ksar El Kebir', 35, -5.9],
  ['Laayoune', 27.14, -13.19, 'El Aaiun', 'العيون'],
  ['Larache', 35.19, -6.16],
  ['Marrakech', 31.63, -8, 'Marrakesh', 'مراكش'],
  ['Martil', 35.62, -5.28],
  ['Meknes', 33.89, -5.55, 'مكناس'],
  ['Midelt', 32.69, -4.75],
  ['Mohammedia', 33.69, -7.38, 'المحمدية'],
  ['Nador', 35.17, -2.93, 'الناظور'],
  ['Ouarzazate', 30.92, -6.89, 'ورزازات'],
  ['Oualidia', 32.73, -9.03],
  ['Oued Zem', 32.86, -6.57],
  ['Oujda', 34.68, -1.91, 'وجدة'],
  ['Rabat', 34.01, -6.83, 'الرباط'],
  ['Safi', 32.3, -9.24, 'Asfi', 'آسفي'],
  ['Sale', 34.05, -6.8, 'سلا'],
  ['Sefrou', 33.83, -4.83],
  ['Settat', 33, -7.62, 'سطات'],
  ['Sidi Bennour', 32.65, -8.43],
  ['Sidi Kacem', 34.22, -5.71],
  ['Sidi Slimane', 34.26, -5.93],
  ['Skhirat', 33.85, -7.03],
  ['Smara', 26.74, -11.67, 'Es Semara'],
  ['Tan-Tan', 28.44, -11.1],
  ['Tangier', 35.77, -5.8, 'Tanger', 'طنجة'],
  ['Taounate', 34.54, -4.64],
  ['Taourirt', 34.41, -2.9],
  ['Taroudant', 30.47, -8.88],
  ['Taza', 34.21, -4.01],
  ['Temara', 33.93, -6.91],
  ['Tetouan', 35.58, -5.37, 'تطوان'],
  ['Tinghir', 31.51, -5.53],
  ['Tiznit', 29.7, -9.73],
  ['Youssoufia', 32.25, -8.53],
  ['Zagora', 30.33, -5.84],
]

/** Ignores capitals, accents, spaces and dashes: "EL-JADIDA", "Fès". */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^\p{Letter}]/gu, '')
    .toLowerCase()

const BY_SPELLING = new Map<string, City>(
  CITY_LIST.flatMap(([name, lat, lon, ...others]) =>
    [name, ...others].map((spelling): [string, City] => [normalize(spelling), { name, lat, lon }]),
  ),
)

export const CITY_NAMES = CITY_LIST.map(([name]) => name)

/** City typed at registration, or undefined when the map does not know it. Also accepts "Safi, Maroc". */
export function findCity(place: string): City | undefined {
  for (const part of [place, ...place.split(',')]) {
    const city = BY_SPELLING.get(normalize(part))
    if (city) return city
  }
  return undefined
}
