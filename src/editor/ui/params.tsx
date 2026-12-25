// Panel made from the ParamSpec list of a prefab. Works on any number of objects of the same kind.
import { L, t } from '../../core/i18n';
import type { ObjectDef, ParamSpec, PrefabDef, PrefabParams } from '../../core/types';
import { ColorField, SegmentedControl, Select, Slider, Toggle } from '../../ui/kit';
import { resolveParams } from '../../world/prefabs/registry';

const SWATCHES = ['#f0503c', '#ff8b3d', '#ffc629', '#43c07c', '#45c4c0', '#58a6f5', '#b86bd6', '#f1f3f0', '#3c484f', '#11171a'];

export function ParamFields({ def, list, onChange }: { def: PrefabDef; list: readonly ObjectDef[]; onChange: (patch: PrefabParams, key: string) => void }) {
  const values = list.map((o) => resolveParams(def, o.params));
  const v = values[0];
  if (!v) return null;
  return (
    <div class="ed-params">
      {def.params?.map((s) => {
        const mixed = values.some((x) => x[s.key] !== v[s.key]);
        return <Param key={s.key} spec={s} value={v[s.key]} mixed={mixed} onChange={(x) => onChange({ [s.key]: x }, s.key)} />;
      })}
    </div>
  );
}
function Param({ spec: s, value, mixed, onChange }: { spec: ParamSpec; value: number | string | boolean; mixed: boolean; onChange: (v: number | string | boolean) => void }) {
  const label = mixed ? `${t(s.label)} ${t(L('(differs)', '(farklı)'))}` : t(s.label);
  switch (s.type) {
    case 'number': {
      const min = s.min ?? 0, max = s.max ?? 100, step = s.step ?? ((max - min) / 100 >= 1 || (Number.isInteger(s.default) && max - min > 4) ? 1 : 0.05);
      return <Slider compact label={label} min={min} max={max} step={step} default={Number(s.default)} value={Number(value)} onChange={onChange} />;
    }
    case 'bool': return <Toggle label={label} value={Boolean(value)} onChange={onChange} />;
    case 'color': return <ColorField label={label} value={String(value)} swatches={SWATCHES} onChange={onChange} />;
    case 'select': {
      const options = (s.options ?? []).map((o) => ({ value: o.value, label: t(o.label) }));
      const short = options.length <= 3 && options.reduce((n, o) => n + o.label.length, 0) <= 24;
      return short ? <SegmentedControl size="s" label={label} options={options} value={String(value)} onChange={onChange} /> : <Select label={label} options={options} value={String(value)} onChange={onChange} />;
    }
  }
}
