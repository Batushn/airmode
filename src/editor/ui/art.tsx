// Line drawings of the templates: what the place looks like from the start block.
import type { TemplateId } from '../templates';

const GATE = (x: number, y: number, s: number): string => `M${x} ${y}v${-9 * s}h${9 * s}v${9 * s}`;
/** `far` is the landscape, `near` what stands in it, `gates` the yellow part. */
const ART: Record<TemplateId, { far: string; near: string; gates: string }> = {
  field: { far: 'M0 41c14-5 30-6 48-3s32 1 48-3 36-4 64 1v44H0z', near: 'M0 62c30-5 60-6 90-5s50 1 70 0v23H0zM12 46v-9m-4 6 4-9 4 9zM146 45V34m-5 8 5-11 5 11z', gates: `${GATE(66, 62, 1.7)}${GATE(103, 54, 1)}` },
  hall: { far: 'M0 14 80 2l80 12v66H0z', near: 'M0 80V20l80-11 80 11v60h-6V26L80 15 6 26v54zM34 21v59h3V20.5zM123 20.5V80h3V21zM63 17v40h34V17h3v43H60V17z', gates: `${GATE(48, 72, 1.9)}${GATE(90, 62, 1.2)}` },
  canyon: { far: 'M0 12h30l8 14 14 4 6 22h38l8-20 12-6 8-14h36v68H0z', near: 'M0 26h16l8 18 12 6 6 30H0zM160 22h-14l-8 20-10 8-8 30h40z', gates: `${GATE(68, 66, 1.8)}${GATE(80, 52, 0.8)}` },
  forest: { far: 'M0 40 10 22l8 14 8-18 9 18 9-15 9 17 10-20 9 20 9-16 9 15 9-18 9 17 10-15 9 16 9-19 9 18 13-13v57H0z', near: 'M22 80V58H8l9-12h-5l12-20 12 20h-5l9 12H26v22zM136 80V54h-16l10-14h-6l14-24 14 24h-6l10 14h-16v26z', gates: `${GATE(66, 72, 1.9)}${GATE(92, 60, 1)}` },
  city: { far: 'M0 30h14V14h16v22h12V20h18v26h40V18h16v20h14V8h18v24h12v48H0z', near: 'M0 80V36h22v44zM138 80V28h22v52zM5 42h4v5H5zm8 0h4v5h-4zm-8 10h4v5H5zm8 0h4v5h-4zM144 35h4v5h-4zm7 0h4v5h-4zm-7 10h4v5h-4zm7 0h4v5h-4z', gates: `${GATE(62, 74, 2)}${GATE(90, 62, 1)}` },
  stadium: { far: 'M0 44 16 30h128l16 14v36H0z', near: 'M10 44V8h3v36zM147 44V8h3v36zM4 3h15v7H4zM141 3h15v7h-15zM0 48h160v5H0zM0 58h160v3H0z', gates: `${GATE(44, 78, 1.6)}${GATE(72, 72, 1.3)}${GATE(100, 78, 1.6)}` },
  whoop: { far: 'M0 0h160v80H0z', near: 'M0 80V58h160v22zM10 58V34h44v24h-4V48H14v10zM112 58V22h34v36h-3V46h-28v12zM70 58V30h22v28h-2V33H72v25zM120 26h10v6h-10zM134 34h7v5h-7z', gates: `${GATE(26, 34, 0.9)}${GATE(74, 56, 1.5)}` },
};
export function TemplateArt({ id }: { id: TemplateId }) {
  const a = ART[id];
  return <svg class={`ed-art ed-art-${id}`} viewBox="0 0 160 80" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="far" d={a.far} /><path class="near" d={a.near} /><path class="gates" d={a.gates} /></svg>;
}
