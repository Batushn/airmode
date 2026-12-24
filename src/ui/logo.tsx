// The AIRMODE wordmark, drawn for this project: the bar of the A is the horizon of a banked aircraft. The icon in public/ uses the same A.
const BAR = 'M-13.0 75.5 113.0 44.1 113.0 59.5 -13.0 90.9Z';
const GAP = 'M-45.0 76.2 145.0 28.9 145.0 58.8 -45.0 106.1Z';
const LETTERS: [x: number, path: string][] = [
  [127, 'M0 0H25V100H0Z'],
  [163, 'M0 0H64C85 0 96 12 96 32 96 48 88 59 74 63L99 100H69L48 66H25V100H0ZM25 21V45H60C67 45 70 40 70 33 70 25 67 21 60 21Z'],
  [273, 'M0 100V0H35L62 55 89 0H124V100H99V37L72 91H52L25 37V100Z'],
  [408, 'M48 0H66C98 0 114 18 114 50 114 82 98 100 66 100H48C16 100 0 82 0 50 0 18 16 0 48 0ZM51 22C33 22 26 31 26 50 26 69 33 78 51 78H63C81 78 88 69 88 50 88 31 81 22 63 22Z'],
  [533, 'M0 0H57C91 0 108 18 108 50 108 82 91 100 57 100H0ZM25 22V78H55C74 78 82 69 82 50 82 31 74 22 55 22Z'],
  [652, 'M0 0H88V21H25V39H83V60H25V79H90V100H0Z'],
];

export function Wordmark({ class: cls, bar = 'var(--yellow)' }: { class?: string; bar?: string }) {
  return (
    <svg class={cls} viewBox="-14 -1 757 102" role="img" aria-label="AIRMODE" fill="currentColor">
      <mask id="am-cut" maskUnits="userSpaceOnUse" x="-20" y="-5" width="160" height="110"><path d="M-20 -5h160v110h-160z" fill="#fff" /><path d={GAP} fill="#000" /></mask>
      <path d="M0 100 40 0H74L114 100H85L57 34 29 100Z" mask="url(#am-cut)" />
      {LETTERS.map(([x, d]) => <path key={x} transform={`translate(${x})`} d={d} fill-rule="evenodd" />)}
      <path d={BAR} fill={bar} />
    </svg>
  );
}
