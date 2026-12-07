import type { Feature, Geometry, Point } from 'geojson';
import { QUICK_LOCATION_PRESETS } from '../constants/themes';
import type { SearchEntry } from '../types/map';

interface PlaceFeatureProps {
  name: string;
  adm0name: string;
  pop_max: number;
}

const BENGALI_ALIASES: Record<string, string[]> = {
  Bangladesh: ['বাংলাদেশ', 'bangladesh', 'bd'],
  Dhaka: ['ঢাকা', 'dhaka'],
  Chattogram: ['চট্টগ্রাম', 'chittagong', 'chattogram'],
  Sylhet: ['সিলেট', 'sylhet'],
  Rajshahi: ['রাজশাহী', 'rajshahi'],
  Khulna: ['খুলনা', 'khulna'],
  Barishal: ['বরিশাল', 'barisal', 'barishal'],
  Rangpur: ['রংপুর', 'rangpur'],
  "Cox's Bazar": ['কক্সবাজার', 'coxs bazar', 'cox bazar'],
  Cumilla: ['কুমিল্লা', 'comilla', 'cumilla'],
  Comilla: ['কুমিল্লা', 'cumilla', 'comilla'],
  Gazipur: ['গাজীপুর', 'gazipur'],
  Narayanganj: ['নারায়ণগঞ্জ', 'নারায়ণগঞ্জ', 'narayanganj'],
  Mymensingh: ['ময়মনসিংহ', 'ময়মনসিংহ', 'mymensingh'],
  Tangail: ['টাঙ্গাইল', 'tangail'],
  Bogura: ['বগুড়া', 'বগুড়া', 'bogra', 'bogura'],
  Jashore: ['যশোর', 'jessore', 'jashore'],
  Kolkata: ['কলকাতা', 'kolkata', 'calcutta'],
  'New York': ['নিউ ইয়র্ক', 'new york', 'nyc', 'manhattan'],
  London: ['লন্ডন', 'london'],
  Tokyo: ['টোকিও', 'tokyo'],
  Paris: ['প্যারিস', 'paris'],
  Dubai: ['দুবাই', 'dubai'],
  Singapore: ['সিঙ্গাপুর', 'singapore'],
  Bangkok: ['ব্যাংকক', 'bangkok'],
  Istanbul: ['ইস্তাম্বুল', 'istanbul'],
};

const BANGLADESH_DISTRICTS: SearchEntry[] = [
  { id: 'bd-gazipur', name: 'Gazipur', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.4184, lat: 23.9997, zoom: 14.4, pop: 1800000, aliases: ['গাজীপুর', 'gazipur'] },
  { id: 'bd-narayanganj', name: 'Narayanganj', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.5000, lat: 23.6238, zoom: 14.4, pop: 1600000, aliases: ['নারায়ণগঞ্জ', 'নারায়ণগঞ্জ', 'narayanganj'] },
  { id: 'bd-savar', name: 'Savar', subtitle: 'Dhaka District · Bangladesh', kind: 'city', lon: 90.2667, lat: 23.8583, zoom: 14.4, pop: 900000, aliases: ['সাভার', 'savar'] },
  { id: 'bd-chattogram', name: 'Chattogram', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.8326, lat: 22.3450, zoom: 14.4, pop: 5000000, aliases: ['চট্টগ্রাম', 'chittagong', 'chattogram'] },
  { id: 'bd-coxsbazar', name: "Cox's Bazar", subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.9798, lat: 21.4272, zoom: 14.4, pop: 600000, aliases: ['কক্সবাজার', 'coxs bazar', 'cox bazar'] },
  { id: 'bd-sylhet', name: 'Sylhet', subtitle: 'Sylhet Division · Bangladesh', kind: 'city', lon: 91.8687, lat: 24.8949, zoom: 14.4, pop: 950000, aliases: ['সিলেট', 'sylhet'] },
  { id: 'bd-rajshahi', name: 'Rajshahi', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 88.5950, lat: 24.3710, zoom: 14.4, pop: 950000, aliases: ['রাজশাহী', 'rajshahi'] },
  { id: 'bd-khulna', name: 'Khulna', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.5530, lat: 22.8160, zoom: 14.4, pop: 1500000, aliases: ['খুলনা', 'khulna'] },
  { id: 'bd-barishal', name: 'Barishal', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 90.3696, lat: 22.7010, zoom: 14.4, pop: 600000, aliases: ['বরিশাল', 'barisal', 'barishal'] },
  { id: 'bd-rangpur', name: 'Rangpur', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 89.2500, lat: 25.7439, zoom: 14.4, pop: 800000, aliases: ['রংপুর', 'rangpur'] },
  { id: 'bd-mymensingh', name: 'Mymensingh', subtitle: 'Mymensingh Division · Bangladesh', kind: 'city', lon: 90.4073, lat: 24.7471, zoom: 14.4, pop: 800000, aliases: ['ময়মনসিংহ', 'ময়মনসিংহ', 'mymensingh'] },
  { id: 'bd-cumilla', name: 'Cumilla', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.1809, lat: 23.4607, zoom: 14.4, pop: 750000, aliases: ['কুমিল্লা', 'comilla', 'cumilla'] },
  { id: 'bd-bogura', name: 'Bogura', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 89.3711, lat: 24.8481, zoom: 14.4, pop: 650000, aliases: ['বগুড়া', 'বগুড়া', 'bogra', 'bogura'] },
  { id: 'bd-tangail', name: 'Tangail', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 89.9167, lat: 24.2513, zoom: 14.4, pop: 450000, aliases: ['টাঙ্গাইল', 'tangail'] },
  { id: 'bd-narsingdi', name: 'Narsingdi', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.7177, lat: 23.9208, zoom: 14.4, pop: 450000, aliases: ['নরসিংদী', 'narsingdi'] },
  { id: 'bd-feni', name: 'Feni', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.3976, lat: 23.0159, zoom: 14.4, pop: 400000, aliases: ['ফেনী', 'feni'] },
  { id: 'bd-noakhali', name: 'Noakhali (Maijdee)', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.0973, lat: 22.8724, zoom: 14.4, pop: 450000, aliases: ['নোয়াখালী', 'নোয়াখালী', 'noakhali', 'maijdee'] },
  { id: 'bd-brahmanbaria', name: 'Brahmanbaria', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.1116, lat: 23.9608, zoom: 14.4, pop: 400000, aliases: ['ব্রাহ্মণবাড়িয়া', 'ব্রাহ্মণবাড়িয়া', 'brahmanbaria'] },
  { id: 'bd-chandpur', name: 'Chandpur', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 90.6713, lat: 23.2333, zoom: 14.4, pop: 380000, aliases: ['চাঁদপুর', 'chandpur'] },
  { id: 'bd-kushtia', name: 'Kushtia', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.1199, lat: 23.9013, zoom: 14.4, pop: 420000, aliases: ['কুষ্টিয়া', 'কুষ্টিয়া', 'kushtia'] },
  { id: 'bd-jashore', name: 'Jashore', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.2167, lat: 23.1634, zoom: 14.4, pop: 480000, aliases: ['যশোর', 'jessore', 'jashore'] },
  { id: 'bd-dinajpur', name: 'Dinajpur', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 88.6332, lat: 25.6279, zoom: 14.4, pop: 450000, aliases: ['দিনাজপুর', 'dinajpur'] },
  { id: 'bd-pabna', name: 'Pabna', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 89.2372, lat: 24.0064, zoom: 14.4, pop: 400000, aliases: ['পাবনা', 'pabna'] },
  { id: 'bd-sirajganj', name: 'Sirajganj', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 89.7007, lat: 24.4534, zoom: 14.4, pop: 380000, aliases: ['সিরাজগঞ্জ', 'sirajganj'] },
  { id: 'bd-faridpur', name: 'Faridpur', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 89.8406, lat: 23.6071, zoom: 14.4, pop: 350000, aliases: ['ফরিদপুর', 'faridpur'] },
  { id: 'bd-manikganj', name: 'Manikganj', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.0018, lat: 23.8644, zoom: 14.4, pop: 300000, aliases: ['মানিকগঞ্জ', 'manikganj'] },
  { id: 'bd-munshiganj', name: 'Munshiganj', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.5305, lat: 23.5422, zoom: 14.4, pop: 300000, aliases: ['মুন্সীগঞ্জ', 'munshiganj'] },
  { id: 'bd-kishoreganj', name: 'Kishoreganj', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.7829, lat: 24.4331, zoom: 14.4, pop: 350000, aliases: ['কিশোরগঞ্জ', 'kishoreganj'] },
  { id: 'bd-jamalpur', name: 'Jamalpur', subtitle: 'Mymensingh Division · Bangladesh', kind: 'city', lon: 89.9481, lat: 24.9375, zoom: 14.4, pop: 350000, aliases: ['জামালপুর', 'jamalpur'] },
  { id: 'bd-habiganj', name: 'Habiganj', subtitle: 'Sylhet Division · Bangladesh', kind: 'city', lon: 91.4155, lat: 24.3749, zoom: 14.4, pop: 300000, aliases: ['হবিগঞ্জ', 'habiganj'] },
  { id: 'bd-moulvibazar', name: 'Moulvibazar', subtitle: 'Sylhet Division · Bangladesh', kind: 'city', lon: 91.7707, lat: 24.4829, zoom: 14.4, pop: 300000, aliases: ['মৌলভীবাজার', 'moulvibazar'] },
  { id: 'bd-sunamganj', name: 'Sunamganj', subtitle: 'Sylhet Division · Bangladesh', kind: 'city', lon: 91.3992, lat: 25.0658, zoom: 14.4, pop: 280000, aliases: ['সুনামগঞ্জ', 'sunamganj'] },
  { id: 'bd-satkhira', name: 'Satkhira', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.0705, lat: 22.7185, zoom: 14.4, pop: 320000, aliases: ['সাতক্ষীরা', 'satkhira'] },
  { id: 'bd-bagerhat', name: 'Bagerhat', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.7911, lat: 22.6516, zoom: 14.4, pop: 280000, aliases: ['বাগেরহাট', 'bagerhat'] },
  { id: 'bd-jhenaidah', name: 'Jhenaidah', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.1726, lat: 23.5450, zoom: 14.4, pop: 300000, aliases: ['ঝিনাইদহ', 'jhenaidah'] },
  { id: 'bd-naogaon', name: 'Naogaon', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 88.9466, lat: 24.7936, zoom: 14.4, pop: 320000, aliases: ['নওগাঁ', 'naogaon'] },
  { id: 'bd-natore', name: 'Natore', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 88.9869, lat: 24.4206, zoom: 14.4, pop: 300000, aliases: ['নাটোর', 'natore'] },
  { id: 'bd-nawabganj', name: 'Chapainawabganj', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 88.2744, lat: 24.5965, zoom: 14.4, pop: 320000, aliases: ['চাঁপাইনবাবগঞ্জ', 'nawabganj', 'chapainawabganj'] },
  { id: 'bd-patuakhali', name: 'Patuakhali', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 90.3344, lat: 22.3596, zoom: 14.4, pop: 280000, aliases: ['পটুয়াখালী', 'পটুয়াখালী', 'patuakhali'] },
  { id: 'bd-bhola', name: 'Bhola', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 90.6525, lat: 22.6859, zoom: 14.4, pop: 280000, aliases: ['ভোলা', 'bhola'] },
  { id: 'bd-rangamati', name: 'Rangamati', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 92.1985, lat: 22.6533, zoom: 14.4, pop: 240000, aliases: ['রাঙ্গামাটি', 'rangamati'] },
  { id: 'bd-bandarban', name: 'Bandarban', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 92.2184, lat: 22.1953, zoom: 14.4, pop: 220000, aliases: ['বান্দরবান', 'bandarban'] },
  { id: 'bd-khagrachari', name: 'Khagrachari', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 91.9847, lat: 23.1193, zoom: 14.4, pop: 220000, aliases: ['খাগড়াছড়ি', 'খাগড়াছড়ি', 'khagrachari'] },
  { id: 'bd-lakshmipur', name: 'Lakshmipur', subtitle: 'Chattogram Division · Bangladesh', kind: 'city', lon: 90.8412, lat: 22.9425, zoom: 14.4, pop: 300000, aliases: ['লক্ষ্মীপুর', 'lakshmipur'] },
  { id: 'bd-netrokona', name: 'Netrokona', subtitle: 'Mymensingh Division · Bangladesh', kind: 'city', lon: 90.7279, lat: 24.8703, zoom: 14.4, pop: 280000, aliases: ['নেত্রকোণা', 'নেত্রকোনা', 'netrokona'] },
  { id: 'bd-sherpur', name: 'Sherpur', subtitle: 'Mymensingh Division · Bangladesh', kind: 'city', lon: 90.0153, lat: 25.0205, zoom: 14.4, pop: 280000, aliases: ['শেরপুর', 'sherpur'] },
  { id: 'bd-gopalganj', name: 'Gopalganj', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 89.8266, lat: 23.0051, zoom: 14.4, pop: 260000, aliases: ['গোপালগঞ্জ', 'gopalganj'] },
  { id: 'bd-madaripur', name: 'Madaripur', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.1897, lat: 23.1641, zoom: 14.4, pop: 260000, aliases: ['মাদারীপুর', 'madaripur'] },
  { id: 'bd-shariatpur', name: 'Shariatpur', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 90.3547, lat: 23.2423, zoom: 14.4, pop: 240000, aliases: ['শরীয়তপুর', 'শরীয়তপুর', 'shariatpur'] },
  { id: 'bd-rajbari', name: 'Rajbari', subtitle: 'Dhaka Division · Bangladesh', kind: 'city', lon: 89.6445, lat: 23.7574, zoom: 14.4, pop: 240000, aliases: ['রাজবাড়ী', 'রাজবাড়ী', 'rajbari'] },
  { id: 'bd-magura', name: 'Magura', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.4198, lat: 23.4873, zoom: 14.4, pop: 240000, aliases: ['মাগুরা', 'magura'] },
  { id: 'bd-narail', name: 'Narail', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 89.5008, lat: 23.1725, zoom: 14.4, pop: 220000, aliases: ['নড়াইল', 'নড়াইল', 'narail'] },
  { id: 'bd-chuadanga', name: 'Chuadanga', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 88.8424, lat: 23.6402, zoom: 14.4, pop: 250000, aliases: ['চুয়াডাঙ্গা', 'চুয়াডাঙ্গা', 'chuadanga'] },
  { id: 'bd-meherpur', name: 'Meherpur', subtitle: 'Khulna Division · Bangladesh', kind: 'city', lon: 88.6318, lat: 23.7622, zoom: 14.4, pop: 220000, aliases: ['মেহেরপুর', 'meherpur'] },
  { id: 'bd-joypurhat', name: 'Joypurhat', subtitle: 'Rajshahi Division · Bangladesh', kind: 'city', lon: 89.0273, lat: 25.0968, zoom: 14.4, pop: 240000, aliases: ['জয়পুরহাট', 'জয়পুরহাট', 'joypurhat'] },
  { id: 'bd-kurigram', name: 'Kurigram', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 89.6503, lat: 25.8054, zoom: 14.4, pop: 260000, aliases: ['কুড়িগ্রাম', 'কুড়িগ্রাম', 'kurigram'] },
  { id: 'bd-gaibandha', name: 'Gaibandha', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 89.5425, lat: 25.3288, zoom: 14.4, pop: 260000, aliases: ['গাইবান্ধা', 'gaibandha'] },
  { id: 'bd-nilphamari', name: 'Nilphamari', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 88.8560, lat: 25.9318, zoom: 14.4, pop: 260000, aliases: ['নীলফামারী', 'nilphamari'] },
  { id: 'bd-lalmonirhat', name: 'Lalmonirhat', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 89.4450, lat: 25.9923, zoom: 14.4, pop: 240000, aliases: ['লালমনিরহাট', 'lalmonirhat'] },
  { id: 'bd-thakurgaon', name: 'Thakurgaon', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 88.4616, lat: 26.0336, zoom: 14.4, pop: 240000, aliases: ['ঠাকুরগাঁও', 'thakurgaon'] },
  { id: 'bd-panchagarh', name: 'Panchagarh', subtitle: 'Rangpur Division · Bangladesh', kind: 'city', lon: 88.5542, lat: 26.3411, zoom: 14.4, pop: 220000, aliases: ['পঞ্চগড়', 'পঞ্চগড়', 'panchagarh'] },
  { id: 'bd-pirojpur', name: 'Pirojpur', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 89.9720, lat: 22.5841, zoom: 14.4, pop: 220000, aliases: ['পিরোজপুর', 'pirojpur'] },
  { id: 'bd-jhalokati', name: 'Jhalokati', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 90.1987, lat: 22.6406, zoom: 14.4, pop: 200000, aliases: ['ঝালকাঠি', 'jhalokati'] },
  { id: 'bd-barguna', name: 'Barguna', subtitle: 'Barishal Division · Bangladesh', kind: 'city', lon: 90.1266, lat: 22.1592, zoom: 14.4, pop: 220000, aliases: ['বরগুনা', 'barguna'] },
];

export async function loadLocalSearchIndex(): Promise<SearchEntry[]> {
  const entries: SearchEntry[] = [...QUICK_LOCATION_PRESETS, ...BANGLADESH_DISTRICTS];
  const seenNames = new Set(
    entries.map((e) => `${e.name.toLowerCase()}|${e.subtitle.toLowerCase()}`)
  );

  try {
    const res = await fetch(import.meta.env.BASE_URL + 'data/places.geojson');
    if (!res.ok) return entries;
    const fc = (await res.json()) as { features: Feature<Geometry, PlaceFeatureProps>[] };
    for (const f of fc.features) {
      if (f.geometry.type !== 'Point') continue;
      const coords = (f.geometry as Point).coordinates;
      const p = f.properties;
      if (!p?.name || coords.length < 2) continue;
      if (
        p.adm0name === 'Bangladesh' &&
        BANGLADESH_DISTRICTS.some((d) => d.name.toLowerCase() === p.name.toLowerCase())
      ) {
        continue;
      }
      const key = `${p.name.toLowerCase()}|${(p.adm0name || '').toLowerCase()}`;
      if (seenNames.has(key)) continue;
      seenNames.add(key);

      entries.push({
        id: `place-${p.name}-${p.adm0name}-${coords[0]}`,
        name: p.name,
        subtitle: `${p.adm0name} · City`,
        kind: 'city',
        lon: coords[0],
        lat: coords[1],
        zoom: 14.4,
        pop: p.pop_max ?? 0,
        aliases: BENGALI_ALIASES[p.name],
      });
    }
  } catch {
    // Graceful fallback to bundled presets + 64 Bangladesh districts + online geocoders
  }
  return entries;
}

export function searchLocalIndex(index: SearchEntry[], query: string): SearchEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return QUICK_LOCATION_PRESETS;

  const exact: SearchEntry[] = [];
  const startsWith: SearchEntry[] = [];
  const includes: SearchEntry[] = [];

  for (const item of index) {
    const lowerName = item.name.toLowerCase();
    const aliasExact = item.aliases?.some((a) => a.toLowerCase() === q);
    const aliasMatch = item.aliases?.some((a) => a.toLowerCase().includes(q));
    if (lowerName === q || aliasExact) {
      exact.push(item);
    } else if (
      lowerName.startsWith(q) ||
      item.aliases?.some((a) => a.toLowerCase().startsWith(q))
    ) {
      startsWith.push(item);
    } else if (lowerName.includes(q) || item.subtitle.toLowerCase().includes(q) || aliasMatch) {
      includes.push(item);
    }
  }

  const byPop = (a: SearchEntry, b: SearchEntry) => (b.pop ?? 0) - (a.pop ?? 0);
  exact.sort(byPop);
  startsWith.sort(byPop);
  includes.sort(byPop);

  return [...exact, ...startsWith, ...includes].slice(0, 8);
}

interface ArcGisCandidate {
  address?: string;
  location?: { x?: number; y?: number };
  score?: number;
  attributes?: {
    Type?: string;
    PlaceName?: string;
    City?: string;
    Region?: string;
    Country?: string;
  };
}

function arcgisTypeRank(type?: string): number {
  const t = (type || '').toLowerCase();
  if (t.includes('city') || t.includes('town') || t.includes('village')) return 110;
  if (t.includes('neighborhood') || t.includes('district') || t.includes('metro')) return 100;
  if (t.includes('street') || t.includes('address') || t.includes('road')) return 95;
  if (t.includes('county') || t.includes('municipality')) return 85;
  if (t.includes('tourist') || t.includes('park') || t.includes('university')) return 80;
  if (t.includes('state') || t.includes('province')) return 60;
  if (t.includes('country')) return 50;
  return 70;
}

function arcgisZoom(type?: string): number {
  const t = (type || '').toLowerCase();
  if (t.includes('country')) return 5.8;
  if (t.includes('state') || t.includes('province')) return 13.8;
  if (
    t.includes('neighborhood') ||
    t.includes('district') ||
    t.includes('street') ||
    t.includes('address') ||
    t.includes('road') ||
    t.includes('tourist') ||
    t.includes('park') ||
    t.includes('university')
  ) {
    return 15.2;
  }
  return 14.4;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    name?: string;
    street?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    type?: string;
    osm_value?: string;
  };
}

function photonTypeRank(type?: string): number {
  switch (type) {
    case 'city':
      return 110;
    case 'district':
    case 'locality':
      return 100;
    case 'street':
    case 'house':
      return 92;
    case 'county':
      return 85;
    case 'state':
      return 60;
    case 'country':
      return 50;
    default:
      return 70;
  }
}

function photonZoom(type?: string, osmValue?: string): number {
  if (type === 'country') return 5.8;
  if (type === 'state') return 13.8;
  if (type === 'county') return 14.4;
  if (type === 'city' || osmValue === 'town' || osmValue === 'city') return 14.4;
  if (type === 'district' || type === 'locality' || type === 'street' || type === 'house') {
    return 15.2;
  }
  return 14.4;
}

const searchCache = new Map<string, SearchEntry[]>();

async function queryArcGis(q: string, signal?: AbortSignal): Promise<SearchEntry[]> {
  try {
    const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&SingleLine=${encodeURIComponent(
      q
    )}&maxLocations=8&outFields=PlaceName,Type,City,Region,Country`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return [];
    const data = (await res.json()) as { candidates?: ArcGisCandidate[] };
    const candidates = (data.candidates ?? []).filter(
      (c) => typeof c.location?.x === 'number' && typeof c.location?.y === 'number'
    );
    if (candidates.length === 0) return [];

    const sorted = [...candidates].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (Math.abs(scoreDiff) > 6) return scoreDiff;
      return arcgisTypeRank(b.attributes?.Type) - arcgisTypeRank(a.attributes?.Type);
    });

    const mapped: SearchEntry[] = [];
    const seen = new Set<string>();
    for (const c of sorted) {
      const lon = c.location!.x!;
      const lat = c.location!.y!;
      const attr = c.attributes ?? {};
      const label = attr.PlaceName || c.address || q;
      const subParts = [attr.City, attr.Region, attr.Country].filter(
        (p, idx, arr) => Boolean(p) && p !== label && arr.indexOf(p) === idx
      );
      const subtitle = subParts.slice(0, 2).join(', ') || attr.Type || 'Location';
      const dedup = `${label.toLowerCase()}|${lon.toFixed(2)}|${lat.toFixed(2)}`;
      if (seen.has(dedup)) continue;
      seen.add(dedup);

      const t = (attr.Type || '').toLowerCase();
      mapped.push({
        id: `arcgis-${lon.toFixed(4)}-${lat.toFixed(4)}`,
        name: label,
        subtitle,
        kind: t.includes('country') ? 'country' : t.includes('state') ? 'region' : 'city',
        lon,
        lat,
        zoom: arcgisZoom(attr.Type),
      });
      if (mapped.length >= 6) break;
    }
    return mapped;
  } catch {
    return [];
  }
}

async function queryPhoton(q: string, signal?: AbortSignal): Promise<SearchEntry[]> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`,
      { headers: { Accept: 'application/json' }, signal }
    );
    if (!res.ok) return [];
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const features = data.features ?? [];
    if (features.length === 0) return [];

    const sorted = [...features].sort(
      (a, b) => photonTypeRank(b.properties?.type) - photonTypeRank(a.properties?.type)
    );
    const mapped: SearchEntry[] = [];
    const seen = new Set<string>();
    for (const f of sorted) {
      const coords = f.geometry?.coordinates;
      const p = f.properties;
      if (!coords || coords.length < 2 || !p) continue;
      const label = p.name || p.street || p.city || p.county || p.state || p.country || q;
      const subParts = [p.city, p.county, p.state, p.country].filter(
        (part, idx, arr) => Boolean(part) && part !== label && arr.indexOf(part) === idx
      );
      const subtitle = subParts.slice(0, 2).join(', ') || p.type || 'Location';
      const dedup = `${label.toLowerCase()}|${subtitle.toLowerCase()}`;
      if (seen.has(dedup)) continue;
      seen.add(dedup);

      mapped.push({
        id: `photon-${p.osm_id ?? coords[0]}-${coords[1]}`,
        name: label,
        subtitle,
        kind: p.type === 'country' ? 'country' : p.type === 'state' ? 'region' : 'city',
        lon: coords[0],
        lat: coords[1],
        zoom: photonZoom(p.type, p.osm_value),
      });
      if (mapped.length >= 6) break;
    }
    return mapped;
  } catch {
    return [];
  }
}

export async function searchLocationsOnline(
  query: string,
  signal?: AbortSignal
): Promise<SearchEntry[]> {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = q.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  // Primary: ArcGIS World Geocoder (streets, alleys, districts, cities, Bengali + English worldwide)
  const arcHits = await queryArcGis(q, signal);
  if (arcHits.length > 0) {
    searchCache.set(cacheKey, arcHits);
    return arcHits;
  }

  // Secondary: Photon (OSM geocoder, JSON-guarded)
  const photonHits = await queryPhoton(q, signal);
  if (photonHits.length > 0) {
    searchCache.set(cacheKey, photonHits);
    return photonHits;
  }

  // Tertiary: Open-Meteo Geocoding API
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        q
      )}&count=6&language=en&format=json`,
      { signal }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{
          id: number;
          name: string;
          latitude: number;
          longitude: number;
          country?: string;
          admin1?: string;
          feature_code?: string;
        }>;
      };
      const items = (data.results ?? []).map((item) => ({
        id: `om-${item.id}`,
        name: item.name,
        subtitle: [item.admin1, item.country].filter(Boolean).join(', ') || 'Location',
        kind: (item.feature_code === 'PCLI' ? 'country' : 'city') as SearchEntry['kind'],
        lon: item.longitude,
        lat: item.latitude,
        zoom: item.feature_code === 'PCLI' ? 5.8 : 14.4,
      }));
      if (items.length > 0) {
        searchCache.set(cacheKey, items);
      }
      return items;
    }
  } catch {
    // Ignore aborted / offline
  }

  return [];
}

export async function geocodeLocationOnline(query: string): Promise<SearchEntry | null> {
  const hits = await searchLocationsOnline(query);
  return hits[0] ?? null;
}
