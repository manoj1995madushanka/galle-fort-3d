const icon = (body: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

export const ICON = {
  passport: icon('<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3.4"/><path d="M8.600 10h6.800M9 17h6"/>'),
  morning: icon('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 9V5M9.500 7L12 4.500 14.500 7M5 12l1.500 1M19 12l-1.500 1"/>'),
  midday: icon('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>'),
  sunset: icon('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.500 6.500L12 9l2.500-2.500M5 12l1.500 1M19 12l-1.500 1"/>'),
  night: icon('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'),
  soundOn: icon('<path d="M4 9.500v5h3.500L12 18V6L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>'),
  soundOff: icon('<path d="M4 9.500v5h3.500L12 18V6L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
  photo: icon('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.400"/>'),
  settings: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  map: icon('<path d="M9 5L3.500 7v12L9 17l6 2 5.500-2V5L15 7zM9 5v12M15 7v12"/>'),
  walk: icon('<circle cx="13" cy="4.500" r="1.600"/><path d="M12.500 8.500l-1 5 3 3 1 4.500M11.500 13.500L9.500 18 7 20.500M12.500 8.500L9 10.500V13M12.500 8.500l2.500 3 2.500.500"/>'),
  run: icon('<circle cx="15" cy="4.500" r="1.600"/><path d="M13.500 8.500l-3 4.500 3.500 2.500-1 5M10.500 13L8 16.500H4M13.500 8.500L9.500 8 7.500 11M13.500 8.500l2 3H19"/>'),
  fly: icon('<path d="M3 9c3.500-2 6.500-1 9 3 2.500-4 5.500-5 9-3M12 12v3"/>'),
  up: icon('<path d="M6 14l6-6 6 6"/>'),
  down: icon('<path d="M6 10l6 6 6-6"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  arrow: icon('<path d="M12 20V5M6.500 10.500L12 5l5.500 5.500"/>'),
  out: icon('<path d="M10 5H5v14h14v-5M14 5h5v5M19 5l-8 8"/>'),
}
