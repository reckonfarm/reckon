// Condition class a forecast's short words resolve to; WeatherGlyph paints each as
// a custom brand SVG. One reader of NWS's short forecast, shared by the seven-day
// carousel and the morning page.
export type IconKind = 'sun' | 'partly' | 'cloud' | 'rain' | 'snow' | 'storm'

export function iconFor(short: string): IconKind {
  const t = short.toLowerCase()
  if (/thunder|tstm|storm/.test(t)) return 'storm'
  if (/snow|flurr|sleet|ice|wintry|blizzard/.test(t)) return 'snow'
  if (/rain|shower|drizzle/.test(t)) return 'rain'
  if (/partly|mostly sunny|partly sunny|few clouds/.test(t)) return 'partly'
  if (/cloud|overcast/.test(t)) return 'cloud'
  if (/sun|clear|fair/.test(t)) return 'sun'
  return 'cloud'
}
