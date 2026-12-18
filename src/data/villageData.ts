/**
 * Manually maintained village-center dataset for the prototype.
 *
 * IMPORTANT: coordinates are APPROXIMATE village-center points entered by hand for
 * demonstration. They are NOT surveyed field/farm locations and must be verified
 * (e.g. by the FPO) before any real-world use. No geocoding service is called.
 */
export interface VillageCenter {
  id: string
  name: string
  nameMr: string
  nameHi: string
  nameKn: string
  nameBn: string
  /** extra spellings / romanisations used for matching spoken answers */
  aliases: string[]
  lat: number
  lng: number
  taluka: string
  district: string
}

const T = 'Junnar'
const D = 'Pune'

export const VILLAGES: VillageCenter[] = [
  { id: 'junnar', name: 'Junnar', nameMr: 'जुन्नर', nameHi: 'जुन्नर', nameKn: 'ಜುನ್ನರ್', nameBn: 'জুন্নার', aliases: ['ಜುನ್ನರ್', 'জুন্নার', 'junnar', 'junner', 'junar', 'जुन्नर', 'जुन्नेर'], lat: 19.2096, lng: 73.8750, taluka: T, district: D },
  { id: 'narayangaon', name: 'Narayangaon', nameMr: 'नारायणगाव', nameHi: 'नारायणगांव', nameKn: 'ನಾರಾಯಣಗಾಂವ್', nameBn: 'নারায়ণগাঁও', aliases: ['ನಾರಾಯಣಗಾಂವ್', 'নারায়ণগাঁও', 'narayangaon', 'narayangav', 'narayan gaon', 'नारायणगाव', 'नारायणगांव', 'नारायण गाव'], lat: 19.1262, lng: 73.9654, taluka: T, district: D },
  { id: 'otur', name: 'Otur', nameMr: 'ओतूर', nameHi: 'ओतूर', nameKn: 'ಓತೂರ್', nameBn: 'ওতুর', aliases: ['ಓತೂರ್', 'ওতুর', 'otur', 'ootur', 'ओतूर', 'ओतुर'], lat: 19.2172, lng: 73.9318, taluka: T, district: D },
  { id: 'alephata', name: 'Alephata', nameMr: 'आळेफाटा', nameHi: 'आलेफाटा', nameKn: 'ಆಳೆಫಾಟಾ', nameBn: 'আলেফাটা', aliases: ['ಆಳೆಫಾಟಾ', 'আলেফাটা', 'alephata', 'alefata', 'aale phata', 'ale phata', 'आळेफाटा', 'आळे फाटा', 'आलेफाटा'], lat: 19.1608, lng: 74.0083, taluka: T, district: D },
  { id: 'ale', name: 'Ale', nameMr: 'आळे', nameHi: 'आले', nameKn: 'ಆಳೆ', nameBn: 'আলে', aliases: ['ಆಳೆ', 'আলে', 'ale', 'aale', 'आळे', 'आले'], lat: 19.1480, lng: 74.0020, taluka: T, district: D },
  { id: 'belhe', name: 'Belhe', nameMr: 'बेल्हे', nameHi: 'बेल्हे', nameKn: 'ಬೆಲ್ಹೆ', nameBn: 'বেল্হে', aliases: ['ಬೆಲ್ಹೆ', 'বেল্হে', 'belhe', 'belhey', 'bela', 'बेल्हे', 'बेल्हा'], lat: 19.0933, lng: 74.0283, taluka: T, district: D },
  { id: 'ozar', name: 'Ozar', nameMr: 'ओझर', nameHi: 'ओझर', nameKn: 'ಓಝರ್', nameBn: 'ওজার', aliases: ['ಓಝರ್', 'ওজার', 'ozar', 'ojhar', 'ozhar', 'ओझर'], lat: 19.1370, lng: 73.9040, taluka: T, district: D },
  { id: 'rajuri', name: 'Rajuri', nameMr: 'राजुरी', nameHi: 'राजुरी', nameKn: 'ರಾಜುರಿ', nameBn: 'রাজুরি', aliases: ['ರಾಜುರಿ', 'রাজুরি', 'rajuri', 'rajoori', 'राजुरी'], lat: 19.0583, lng: 74.0306, taluka: T, district: D },
  { id: 'pimpalgaon-joga', name: 'Pimpalgaon Joga', nameMr: 'पिंपळगाव जोगा', nameHi: 'पिंपलगांव जोगा', nameKn: 'ಪಿಂಪಳಗಾಂವ್ ಜೋಗಾ', nameBn: 'পিম্পলগাঁও জোগা', aliases: ['ಪಿಂಪಳಗಾಂವ್ ಜೋಗಾ', 'পিম্পলগাঁও জোগা', 'pimpalgaon joga', 'pimpalgaon', 'pimpalgav joga', 'पिंपळगाव जोगा', 'पिंपळगाव', 'पिंपलगांव'], lat: 19.2310, lng: 73.8100, taluka: T, district: D },
  { id: 'khodad', name: 'Khodad', nameMr: 'खोडद', nameHi: 'खोडद', nameKn: 'ಖೋಡದ್', nameBn: 'খোডদ', aliases: ['ಖೋಡದ್', 'খোডদ', 'khodad', 'khodd', 'खोडद'], lat: 19.1050, lng: 73.9350, taluka: T, district: D },
  { id: 'dhamani', name: 'Dhamani', nameMr: 'धामणी', nameHi: 'धामणी', nameKn: 'ಧಾಮಣಿ', nameBn: 'ধামনি', aliases: ['ಧಾಮಣಿ', 'ধামনি', 'dhamani', 'dhamni', 'धामणी', 'धामनी'], lat: 19.1950, lng: 74.0450, taluka: T, district: D },
  { id: 'sherapur', name: 'Sherapur', nameMr: 'शेरापूर', nameHi: 'शेरापुर', nameKn: 'ಶೇರಾಪುರ', nameBn: 'শেরাপুর', aliases: ['ಶೇರಾಪುರ', 'শেরাপুর', 'sherapur', 'sherapoor', 'शेरापूर', 'शेरापुर'], lat: 19.2450, lng: 73.9700, taluka: T, district: D },
]

const norm = (s: string) => s.trim().toLowerCase()

export function findVillageByName(name: string | null | undefined): VillageCenter | undefined {
  if (!name) return undefined
  const n = norm(name)
  return VILLAGES.find((v) => norm(v.name) === n || v.nameMr === name.trim() || v.nameHi === name.trim() || v.aliases.some((a) => norm(a) === n))
}

export function villageDisplayName(v: VillageCenter, lang: 'mr-IN' | 'hi-IN' | 'en-IN' | 'kn-IN' | 'bn-IN') {
  return lang === 'mr-IN' ? v.nameMr : lang === 'hi-IN' ? v.nameHi : lang === 'kn-IN' ? v.nameKn : lang === 'bn-IN' ? v.nameBn : v.name
}

export const JUNNAR_CENTER: [number, number] = [19.17, 73.93]
