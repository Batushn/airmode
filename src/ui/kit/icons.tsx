// Own icon set on a 24 px grid: 2 px strokes, square ends, a few solid parts. Always decorative, the control carries the name.
import type { ComponentChildren, CSSProperties } from 'preact';

const fill = { fill: 'currentColor', stroke: 'none' } as const;
const icons = {
  fly: () => <path d="M5 3.5 20 12 5 20.5z" {...fill} />,
  train: () => <><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /></>,
  race: () => <><path d="M4 21V3h15l-3.5 5 3.5 5H4" /></>,
  garage: () => <><path d="M14.5 6.2a4 4 0 0 0-5.2 5L3.5 17a2.1 2.1 0 0 0 3 3l5.8-5.8a4 4 0 0 0 5-5.2l-2.7 2.7-2.6-.8-.8-2.6z" /></>,
  map: () => <><path d="m3 6 6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5z" /><path d="M9 3.5V18M15 6v14.5" /></>,
  designer: () => <><path d="M4 20h4L19.5 8.5l-4-4L4 16z" /><path d="m13 7 4 4" /></>,
  replay: () => <><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M3.5 3v4.2h4.2" /><path d="m10.5 8.8 5 3.2-5 3.2z" {...fill} /></>,
  settings: () => <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  drone: () => <><circle cx="5.5" cy="6" r="2.8" /><circle cx="18.5" cy="6" r="2.8" /><circle cx="5.5" cy="18" r="2.8" /><circle cx="18.5" cy="18" r="2.8" /><path d="m7.6 8 8.8 8M16.4 8l-8.8 8" /></>,
  battery: () => <><rect x="3" y="7" width="16" height="10" rx="1" /><path d="M21.5 10v4" /><path d="M6 10h6v4H6z" {...fill} /></>,
  controller: () => <><rect x="4" y="6" width="16" height="14" rx="2" /><path d="M7.5 6 6 2M16.5 6 18 2" /><circle cx="8.5" cy="12" r="1.6" /><circle cx="15.5" cy="12" r="1.6" /><path d="M10 17h4" /></>,
  gamepad: () => <><path d="M7 7h10a5 5 0 0 1 4.8 6.2l-1 3.6a2.4 2.4 0 0 1-4.2.8L15 15.5H9l-1.6 2.1a2.4 2.4 0 0 1-4.2-.8l-1-3.6A5 5 0 0 1 7 7z" /><path d="M8 9.7v3M6.5 11.2h3" /><path d="M16 11.2h.01" stroke-width="3" stroke-linecap="round" /></>,
  keyboard: () => <><rect x="2.5" y="6" width="19" height="12" rx="1.5" /><path d="M6 10h1M10 10h1M14 10h1M17.5 10h.5M7.5 14h9" /></>,
  touch: () => <path d="M9 12V5.5a1.5 1.5 0 0 1 3 0V11l5.3 1.3a2 2 0 0 1 1.5 2.3L18 20H10l-4.5-5a1.5 1.5 0 0 1 2.2-2z" />,
  goggles: () => <><path d="M3 8h18v8a2 2 0 0 1-2 2h-4l-1.5-3h-3L9 18H5a2 2 0 0 1-2-2z" /><path d="M1 11v3M23 11v3" /></>,
  sound: () => <><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" /><path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6a8.5 8.5 0 0 1 0 12" /></>,
  screen: () => <><rect x="3" y="4" width="18" height="12.5" rx="1.5" /><path d="M8 20.5h8M12 16.5v4" /></>,
  rotate: () => <><rect x="3" y="11" width="18" height="9" rx="1.5" /><path d="M6 8a6.5 6.5 0 0 1 11.2-3.2" /><path d="M18.2 2v3.6h-3.6" /></>,
  osd: () => <><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4" /><path d="M8 12h2.5M13.5 12H16M12 8.5V10M12 14v1.5" /></>,
  fullscreen: () => <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  data: () => <><path d="M12 3v11" /><path d="m7.5 9.5 4.5 4.5 4.5-4.5" /><path d="M4 16v4.5h16V16" /></>,
  upload: () => <><path d="M12 14.5V3.5" /><path d="M7.5 8 12 3.5 16.5 8" /><path d="M4 16v4.5h16V16" /></>,
  language: () => <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 2.6 3.8 5.6 3.8 9s-1 6.4-3.8 9c-2.8-2.6-3.8-5.6-3.8-9s1-6.4 3.8-9z" /></>,
  rules: () => <><path d="M5 4h14v16H5z" /><path d="m8.5 9 1.5 1.5L12.5 8M8.5 15l1.5 1.5 2.5-2.5M15.5 10h.5M15.5 16h.5" /></>,
  check: () => <path d="m4.5 12.5 5 5L20 6.5" />,
  close: () => <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  back: () => <path d="M10.5 5 4 12l6.5 7M4.5 12H20" />,
  next: () => <path d="M13.5 5 20 12l-6.5 7M19.5 12H4" />,
  chevron: () => <path d="m9 5 7 7-7 7" />,
  down: () => <path d="m5 9 7 7 7-7" />,
  up: () => <path d="m5 15 7-7 7 7" />,
  reset: () => <><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M3.5 3v4.2h4.2" /></>,
  plus: () => <path d="M12 4.5v15M4.5 12h15" />,
  minus: () => <path d="M4.5 12h15" />,
  edit: () => <><path d="M4 20h4L19.5 8.5l-4-4L4 16z" /></>,
  copy: () => <><rect x="8" y="8" width="12" height="12" rx="1" /><path d="M16 8V4H4v12h4" /></>,
  trash: () => <><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" /></>,
  lock: () => <><rect x="5" y="10.5" width="14" height="10" rx="1" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  star: () => <path d="m12 2.8 2.8 6 6.5.8-4.8 4.5 1.2 6.5L12 17.4l-5.7 3.2 1.2-6.5L2.7 9.6l6.5-.8z" {...fill} />,
  star_line: () => <path d="m12 3.8 2.5 5.4 5.9.7-4.3 4.1 1.1 5.8-5.2-2.9-5.2 2.9 1.1-5.8L3.6 9.9l5.9-.7z" />,
  medal: () => <><path d="m8 3 4 7 4-7" /><circle cx="12" cy="15.5" r="5.5" /></>,
  timer: () => <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V9M9.5 2.5h5M12 2.5V6" /></>,
  gate: () => <><path d="M4.5 21V4h15v17" stroke-width="3" /><path d="M2.5 21h4M17.5 21h4" /></>,
  warning: () => <><path d="M12 3.5 22 20.5H2z" /><path d="M12 10v5M12 17.2v.6" /></>,
  info: () => <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.6" /></>,
  pause: () => <path d="M6 4h4.2v16H6zM13.8 4H18v16h-4.2z" {...fill} />,
  exit: () => <><path d="M14 4H4.5v16H14" /><path d="M16 7.5 20.5 12 16 16.5M20 12H9" /></>,
  camera: () => <><path d="M3 7.5h4L9 5h6l2 2.5h4V19H3z" /><circle cx="12" cy="13" r="3.6" /></>,
  eye: () => <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  ghost: () => <><path d="M5 20.5V11a7 7 0 0 1 14 0v9.5l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2z" /><path d="M9.7 11.5h.01M14.3 11.5h.01" stroke-width="2.8" stroke-linecap="round" /></>,
  wind: () => <path d="M3 9h11a3 3 0 1 0-2.8-4M3 13h15.5a2.8 2.8 0 1 1-2.6 3.8M3 17h7.5a2.2 2.2 0 1 1-2 3" />,
  search: () => <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  menu: () => <path d="M4 7h16M4 12h16M4 17h16" />,
  graph: () => <><path d="M4 4v16h16" /><path d="m7 16 4-6 3 3 5-7" /></>,
  link: () => <><path d="M10 14 20 4M14 4h6v6" /><path d="M10 5H4v15h15v-6" /></>,
  chat: () => <><path d="M4 5h16v11H10l-5 4v-4H4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  user: () => <><circle cx="12" cy="8" r="4" /><path d="M4 21c.6-4.5 3.6-7 8-7s7.4 2.5 8 7" /></>,
} satisfies Record<string, () => ComponentChildren>;

export type IconName = keyof typeof icons;
export const iconNames = Object.keys(icons) as IconName[];

export function Icon({ name, size, class: cls, style }: { name: IconName; /** rem, default 1.25 */ size?: number; class?: string; style?: CSSProperties }) {
  return (
    <svg class={`k-icon ${cls ?? ''}`} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"
      style={size ? { ...style, width: `${size}rem`, height: `${size}rem` } : style}>{icons[name]()}</svg>
  );
}
