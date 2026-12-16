const paths = {
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  spark: '<path d="M10 4Q9 12 2 13q7 1 8 9 1-8 9-9-8-1-9-9ZM19 2v6m-3-3h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  rotate:
    '<circle cx="12" cy="10" r="6.5"/><path d="M4.6 10.7C2.9 11.6 2 12.7 2 14c0 2.8 4.5 5 10 5s10-2.2 10-5c0-1.3-.9-2.4-2.6-3.3M9 16.3l3 2.7-3 2.7"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="3.5"/>',
  orbit: '<circle cx="12" cy="12" r="7"/><path d="M5 11c-8 7-3 9 8 4s12-11 5-9"/>',
  solar:
    '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="9"/><circle cx="19" cy="6" r="2" fill="currentColor"/>',
  fly: '<path d="m21 3-7.5 18-3-7.5L3 10.5z"/>',
  muted: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM16 9l6 6m0-6-6 6"/>',
  sound: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  settings:
    '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  arrow: '<path d="M5 19 18.5 5.5M6 5.5h12.5V18"/>',
  bookmark: '<path d="M5.5 5q0-2 2-2h9q2 0 2 2v16L12 16l-6.5 5z"/>',
  focus:
    '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
  help: '<path d="M8 9c0-5.8 8-5.8 8-1 0 3.4-4 3-4 6m0 4v.5"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3m4-6q2-3 5-3h2m-3-3 3 3-3 3"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
}
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] +
    '</svg>'
  )
}
