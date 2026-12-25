// Icons the kit does not have, drawn the same way: 24 px grid, 2 px strokes, square ends, a few solid parts.
import type { ComponentChildren } from 'preact';

const fill = { fill: 'currentColor', stroke: 'none' } as const;
const icons = {
  move: () => <><path d="M12 3v18M3 12h18" /><path d="m9 5.5 3-3 3 3M9 18.5l3 3 3-3M5.5 9l-3 3 3 3M18.5 9l3 3-3 3" /></>,
  rotate: () => <><path d="M19.5 9.5A8 8 0 1 0 20 13" /><path d="M20.5 3.5v6h-6" /></>,
  scale: () => <><path d="M4 14v6h6M20 10V4h-6" /><path d="M20 4 4 20" /></>,
  grid: () => <path d="M3.5 3.5h17v17h-17zM9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />,
  angle: () => <><path d="M20 19.5H4L16 5" /><path d="M13.5 19.5a9.5 9.5 0 0 0-2.8-7.8" /></>,
  magnet: () => <><path d="M6 3.5v9a6 6 0 0 0 12 0v-9h-4v9a2 2 0 0 1-4 0v-9z" /><path d="M6 8h4M14 8h4" /></>,
  slope: () => <><path d="m3 19.5 18-9" /><path d="m9.5 9.5 4-2 2.5 5-4 2z" {...fill} /><path d="m11 8.5-2-4.5" /></>,
  ground: () => <><path d="M3 20.5h18" /><path d="M12 3v11.5M7.5 10.5l4.5 4.5 4.5-4.5" /></>,
  world: () => <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c-5 5.4-5 12.6 0 18M12 3c5 5.4 5 12.6 0 18" /></>,
  local: () => <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" /></>,
  top: () => <><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" /><path d="M12 8v8M8 12h8" /></>,
  focus: () => <><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" /><circle cx="12" cy="12" r="3.4" /></>,
  undo: () => <><path d="M8.5 4 4 8.5 8.5 13" /><path d="M4.5 8.5H14a5.75 5.75 0 0 1 0 11.5H8" /></>,
  redo: () => <><path d="M15.5 4 20 8.5 15.5 13" /><path d="M19.5 8.5H10A5.75 5.75 0 0 0 10 20h6" /></>,
  group: () => <><rect x="6.5" y="6.5" width="7" height="7" {...fill} /><rect x="11.5" y="11.5" width="6" height="6" /><path d="M3 6V3h3M18 3h3v3M21 18v3h-3M6 21H3v-3" /></>,
  mirror: () => <><path d="M12 2.5v3M12 8v3M12 13.5v3M12 19v2.5" /><path d="M8.5 6v12H2.5z" {...fill} /><path d="M15.5 6v12h6z" /></>,
  array: () => <><rect x="2.5" y="8.5" width="5" height="7" {...fill} /><rect x="9.8" y="8.5" width="4.6" height="7" /><rect x="16.8" y="8.5" width="4.6" height="7" /></>,
  align_min: () => <><path d="M4 3v18" /><path d="M7 6h12v4H7zM7 14h7v4H7z" {...fill} /></>,
  align_mid: () => <><path d="M12 3v18" /><path d="M5 6h14v4H5zM8 14h8v4H8z" {...fill} /></>,
  align_max: () => <><path d="M20 3v18" /><path d="M5 6h12v4H5zM10 14h7v4h-7z" {...fill} /></>,
  spread: () => <><path d="M3.5 4v16M20.5 4v16" /><path d="M9.5 7h5v10h-5z" {...fill} /></>,
  unlock: () => <><rect x="5" y="10.5" width="14" height="10" rx="1" /><path d="M8 10.5V7a4 4 0 0 1 7.6-1.7" /></>,
  hide: () => <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><path d="m4 20 16-16" /></>,
  terrain: () => <><path d="M2.5 19.5 9 7l4 7 2.5-4 6 9.5z" /></>,
  sun: () => <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" /></>,
  brush: () => <><path d="M20.5 3.5 11 13" /><path d="M9.5 12.5c-3 0-4 2-4 4.5 0 1.5-1 2.5-2 3 6 1.5 9.5-.5 9-4.5z" {...fill} /></>,
  start: () => <><path d="M3.5 20.5h17" /><path d="M12 3.5 17 12h-3.5v5h-3v-5H7z" {...fill} /></>,
  spot: () => <><path d="M12 21.5S5 14.5 5 9.5a7 7 0 0 1 14 0c0 5-7 12-7 12z" /><circle cx="12" cy="9.5" r="2.2" /></>,
  flip: () => <><path d="M4 8h14M14.5 4 18.5 8l-4 4" /><path d="M20 16H6M9.5 12l-4 4 4 4" /></>,
  tree: () => <><path d="M12 14v7.5" /><path d="M12 2.5 5.5 11H8.5L4 17h16l-4.5-6h3z" /></>,
  route: () => <><circle cx="5" cy="18.5" r="2.5" /><circle cx="19" cy="5.5" r="2.5" /><path d="M7.5 18.5H15a3.250 3.250 0 0 0 0-6.5H9a3.250 3.250 0 0 1 0-6.5h7.5" /></>,
  raise: () => <><path d="M3 19.5c4.5 0 5-8 9-8s4.5 8 9 8z" /><path d="M12 8.5v-6M9 5l3-3 3 3" /></>,
  lower: () => <><path d="M3 10c4.5 0 5 9 9 9s4.5-9 9-9" /><path d="M12 2.5v8M9 7.5l3 3 3-3" /></>,
  smooth: () => <><path d="M3 15c3 0 3-5 6-5s3 5 6 5 3-5 6-5" /><path d="M3 20h18" /></>,
  flatten: () => <><path d="M3 13.5h18" /><path d="M7 13.5V9.5M12 13.5V5M17 13.5V8" /><path d="M3 17.5h18v3H3z" {...fill} /></>,
  ramp: () => <path d="M3 19.5h18V6z" />,
  noise: () => <path d="m2.5 16 3-5 2.5 3.5L11 6l3 9 2.5-5 2 4 3-2.5" />,
  erode: () => <><path d="M3 5c5 0 5 6 9 6s4-4 9-4" /><path d="M8 13c-1 3 1 4 0 7M13 14c-1 2.5 1 3.5 0 6M18 11c-1 3 1 5 0 8" /></>,
  ruler: () => <><path d="m2.500 16.500 14-14 5 5-14 14z" /><path d="m6.500 12.500 2 2M10 9l3 3M13.500 5.500l2 2" /></>,
  drop_in: () => <><path d="M4 13v7.5h16V13" /><path d="M12 3v12M7.5 11l4.5 4.5 4.5-4.5" /></>,
  bake: () => <><circle cx="12" cy="12" r="3.2" {...fill} /><circle cx="12" cy="12" r="8.5" stroke-dasharray="3.5 3" /></>,
} satisfies Record<string, () => ComponentChildren>;

export type EdIconName = keyof typeof icons;
export function EdIcon({ name, size }: { name: EdIconName; size?: number }) {
  return (
    <svg class="k-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"
      style={size ? { width: `${size}rem`, height: `${size}rem` } : undefined}>{icons[name]()}</svg>
  );
}
