// The settings of one school (schools/<slug>/school.json).
export interface Lang3 { es: string; pt: string; en: string }
export interface SchoolConfig {
  slug: string
  name: string
  fullName: string
  /** small line under the name in the install guide (e.g. KITESCHOOL) */
  tagline: string
  appName: string
  storagePrefix: string
  urls: { web: string; students: string; management: string }
  usernameDomain: string
  whatsapp: string
  email: string
  timezone: string
  region: Lang3
  /** shown in the install guide's footer */
  address: string
  spot: { name: string; lat: number; lon: number }
  trip: { enabled: boolean; name: Lang3; description: Lang3 }
  theme: { background: string }
}
