// Link to the page of one asset. key = class:SYMBOL (or crypto:id); the name helps find its description.
export function assetHref(key: string, name?: string): string {
  return `/activo/${encodeURIComponent(key)}${name ? `?n=${encodeURIComponent(name.slice(0, 80))}` : ''}`
}

/** Assets the detail page can show history for (FCI, bonds and "other" have no daily series yet). */
export function hasHistory(key: string): boolean {
  return /^(cedear|stock_ar|stock_us|etf|crypto):/.test(key)
}
