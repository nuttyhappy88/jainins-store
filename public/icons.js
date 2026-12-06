// Rounded 1.75px outline icons, 24px grid, currentColor (design system: Iconography)
const P = {
  home: '<path d="m3 10.5 9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5.5h4V20"/>',
  bag: '<path d="M5.5 7.5h13l1 13h-15z"/><path d="M9 7.5a3 3 0 0 1 6 0"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  message: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L4 20.5l1.3-4.3A8.5 8.5 0 1 1 21 11.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bike: '<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M5.5 17h5l3-7h3l2 7"/><path d="M8 10h4"/>',
  phone: '<path d="M5 4h3.5l2 5-2.4 1.5a11 11 0 0 0 5.4 5.4L15 13.5l5 2V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  send: '<path d="M21 3 3 10.5l7.5 3L14 21z"/><path d="M21 3 10.5 13.5"/>',
  store: '<path d="M3.5 9 5 4h14l1.5 5"/><path d="M3.5 9a2.8 2.8 0 0 0 5.7 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.7 0"/><path d="M5 12v8h14v-8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20.5a6.5 6.5 0 0 0-3.5-5.8"/>',
  coffee: '<path d="M4 8.5h13V14a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10.5h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 2.5v3M12 2.5v3"/>',
  cake: '<path d="M4 21v-8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V21"/><path d="M4 15.5c1.3.9 2.7.9 4 0s2.7-.9 4 0 2.7.9 4 0 2.7-.9 4 0"/><path d="M2.5 21h19M12 10.5V7"/><path d="M12 7a1.5 1.5 0 0 1-1.5-1.5C10.5 4 12 2.5 12 2.5s1.5 1.5 1.5 3A1.5 1.5 0 0 1 12 7z"/>',
  plate: '<circle cx="12" cy="12" r="5"/><path d="M4 3v6a2 2 0 0 0 2 2v10M8 3v6a2 2 0 0 1-2 2M6 3v5"/><path d="M20 21V3c-1.7 1-2.5 3-2.5 5.5V13H20"/>',
  flower: '<circle cx="12" cy="8" r="2"/><path d="M12 6a2.5 2.5 0 1 1 2 1.2A2.5 2.5 0 1 1 13 10a2.5 2.5 0 1 1-2 0 2.5 2.5 0 1 1-1-2.8A2.5 2.5 0 1 1 12 6z"/><path d="M12 10.5V21M12 16.5c-1.7-1.8-4.3-1.9-5.5-1 1 1.9 3.6 2.8 5.5 1zM12 19c1.7-1.8 4.3-1.9 5.5-1-1 1.9-3.6 2.8-5.5 1z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h12v4"/><path d="M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5M15 12H4"/>',
};

export function icon(name, size = 20, cls = '') {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// Which design-system accent a merchant uses
export function themeOf(m) {
  if (!m) return 'cafe';
  if (m.kind === 'bistro') return 'bistro';
  if (m.kind === 'flowers') return 'flowers';
  return /(cake|pastr)/i.test(m.brand || '') ? 'pastry' : 'cafe';
}

export const merchantIcon = (m) => ({ cafe: 'coffee', pastry: 'cake', bistro: 'plate', flowers: 'flower' }[themeOf(m)]);
