import { render } from 'preact';
const q = new URLSearchParams(location.search);
(document.getElementById('scene') as HTMLImageElement).src = `./ui/${q.get('bg') ?? 'track'}.jpg`;
const root = document.getElementById('ui')!;
if (q.has('kit')) { const { KitPage } = await import('./ui.kit'); render(<KitPage />, root); }
await document.fonts.ready;
await (document.getElementById('scene') as HTMLImageElement).decode();
(window as unknown as { __ready: boolean }).__ready = true;
