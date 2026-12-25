// How each model of the catalog is processed. Everything not listed here follows the defaults of its group.
//
// tris      triangle budget of LOD0 (fewer when the surface does not need them)
// tex       [albedo, normal, arm] resolution
// src       resolution of the source textures
// normal    encoder settings of the normal map. ETC1S only for the big cliffs, whose 2k maps hardly differ then
// bake      rebake the normal map for the simplified mesh (scans with a unique unwrap)
// solid     triangles of the collision mesh, 0 = none (the bounding box is good enough, or you fly through)
// origin    bottom (default) | top (hangs from a ceiling) | wall (centre bottom of the back plane) | keep
// scale     corrects sources that are not in real size
// glass     { material: alpha } plain transparent glass, `opaque` = dark reflecting pane, [r, g, b] = the same with its own tint
// cut       { material: alpha map of the API } alpha tested
// veil      the same, blended: wire mesh
// drop      node or material names (RegExp) that are left out
// erase     { map: [[x, y, w, h, dx?, dy?]] } removes brand names and logos, in pixels of the 1k maps
// paint     { material: svg } own picture instead of the albedo
// lods      triangles of LOD1.. as fractions of LOD0, default [0.4, 0.15, 0.05]
// near      factor on the LOD distances, for railings and bars that vanish in the first simplification
// permissive  lets LOD0 merge across the seams of the unwrap, for models that would stay far above their budget
// modules   (names) => [{ id, nodes, ... }] splits a kit; every field above can be overridden per module.
//           nodes are names or { node, move: [x, y, z], flip: x } for kits that come exploded (flip mirrors at a plane of constant x),
//           at: [x, y, z] is the origin of the module in the source, slab: [lo, hi] keeps only the pieces between two planes of constant x
export const TEX = { S: [512, 512, 256], M: [1024, 512, 512], L: [1024, 1024, 512], XL: [2048, 2048, 1024], CLIFF: [2048, 2048, 512], FACADE: [1024, 1024, 512] };

export const GROUPS = {
  rocks: { tris: 6000, tex: TEX.L, normal: { rdo: 7 }, bake: true, solid: 500, tags: ['rock', 'nature'], twoSided: false },
  wood: { tris: 6000, tex: TEX.L, normal: { rdo: 7 }, bake: true, solid: 400, tags: ['wood', 'nature'], twoSided: false },
  plants: { tris: 7000, tex: TEX.M, solid: 0, foliage: true, tags: ['plant', 'nature'] },
  industrial: { tris: 5000, tex: TEX.M, solid: 200, tags: ['industrial'] },
  urban: { tris: 5000, tex: TEX.M, solid: 250, tags: ['urban'] },
  indoor: { tris: 4000, tex: TEX.M, solid: 150, tags: ['indoor'] },
};

/** One module per root node whose name matches; `name` turns the match into the id. */
const each = (re, name = (m) => m[1], extra = {}) => (names) => names.flatMap((n) => { const m = n.match(re); return m ? [{ id: name(m), nodes: [n], ...extra }] : []; });
const byPrefix = (map) => (names) => Object.entries(map).map(([id, re]) => ({ id, nodes: names.filter((n) => re.test(n)) }));

/** Walls with the windows and doors that belong to them, and the horizontal strips. The grid is 3 m, see docs/ASSETS.md. */
function facade(names) {
  const list = [];
  for (const n of names) {
    const m = n.match(/^(wall|base|dado|cornice\d*|crown)_(.+)$/);
    if (!m) continue;
    // The source counts two walls one higher than the door and window that belong into them.
    const [, row] = m, rest = row === 'wall' ? m[2].replace(/^(door_window_small_01)([23])$/, (_, a, k) => a + (k - 1)) : m[2], short = rest.replace(/^standard_standard(_01)?$/, '').replace(/^standard_(?=corner|angled)/, '').replace(/^01$/, '').replace(/_0(1\d)$/, '_$1');
    const id = row === 'wall' ? short || 'wall' : [row, short].filter(Boolean).join('_');
    list.push({ id, nodes: row === 'wall' && names.includes(rest) ? [n, rest] : [n], pivot: { row, suffix: rest }, ...(row === 'wall' ? {} : { solid: 0 }) });
  }
  return list;
}

/** An art print for the picture frame, whose own picture is a placeholder with text: ridges in the evening haze. The frame shows x 168-856. */
const PRINT = (() => {
  const ridge = (y, amp, seed, fill) => {
    let d = 'M120 1024', h = 0;
    for (let x = 120; x <= 904; x += 14) {
      h = Math.sin(x * 0.011 + seed) * 0.5 + Math.sin(x * 0.027 + seed * 2.3) * 0.28 + Math.sin(x * 0.071 + seed * 5.1) * 0.13 + Math.sin(x * 0.19 + seed * 9.7) * 0.05;
      d += `L${x} ${(y - h * amp).toFixed(1)}`;
    }
    return `<path d="${d}L904 1024Z" fill="${fill}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8cdb8"/><stop offset=".55" stop-color="#d9a77c"/><stop offset="1" stop-color="#b9694a"/></linearGradient></defs>
<rect width="1024" height="1024" fill="#e4dfd3"/><svg x="228" y="76" width="568" height="820" viewBox="212 60 600 866" preserveAspectRatio="none"><rect width="1024" height="1024" fill="url(#s)"/><circle cx="596" cy="372" r="72" fill="#ecd9b4"/>
${ridge(560, 90, 1.2, '#b98a78')}${ridge(640, 105, 3.9, '#8d6d6f')}${ridge(730, 95, 5.4, '#5e5562')}${ridge(820, 80, 0.4, '#3a3d4d')}${ridge(915, 60, 2.6, '#1f2633')}</svg></svg>`;
})();

/** Origins of the pier: in the middle of each section on the walking surface, sections follow each other every 2.93 m. */
const PIER = { section_01: { at: [0, 2.64, -1.6] }, section_02: { at: [0, 2.64, -4.53] }, section_03: { at: [0, 2.64, -7.46] }, section_04: { at: [0, 2.64, -10.39] }, section_05: { at: [0, 2.64, -5.78] }, planks: { at: [0, 2.64, 2.19] } };

/** The parts of this kit hang apart in the source. Together a storey is 4 m high; the origin is on the walking surface below it, at the wall. */
function fireEscape() {
  const part = (name, y) => ({ node: `modular_fire_escape_${name}`, move: [0, y, 0] }), at = [0, -2.88, -0.78];
  return [
    { id: 'storey', nodes: [part('stairs', -2), part('platform_middle', -3), part('railing_middle', -4), part('platform_railing', -3.88)], at },
    { id: 'bottom', nodes: [part('platform_bottom', 0), part('railing_bottom', -1)], at },
    { id: 'ladder', nodes: [part('ladder_bottom', 0)], origin: 'wall' },
  ];
}
/** Also exploded: 20 cm sideways and 10 cm in height. */
function streetSeating() {
  const middle = -1.16, end = { node: 'legs_single', move: [0.2, 0, 0] }, arm = { node: 'arm_rest_01', move: [0.2, -0.1, 0] };
  const base = [end, { ...end, flip: middle }, 'seat', { node: 'crossbar', move: [0, 0.1, 0] }, { node: 'suspended_support_01', move: [0, 0.1, 0] }];
  return [
    { id: 'bench', nodes: [...base, arm, { ...arm, flip: middle }, { node: 'back_support_r', move: [0.1, 0.02, 0] }, { node: 'back_support_l', move: [-0.1, 0.02, 0] }, { node: 'seat_back', move: [0, 0.02, 0] }] },
    { id: 'bench_plain', nodes: base },
  ];
}

export const SPECS = {
  // ── rocks
  boulder_01: { tris: 7000 },
  namaqualand_boulder_02: { tris: 6000 },
  namaqualand_boulder_05: { tris: 5000 },
  namaqualand_cliff_02: { tris: 14000, src: '2k', tex: [2048, 1024, 512], solid: 1200 },
  rock_07: { tris: 2500, tex: TEX.S, solid: 0 },
  rock_09: { tris: 1800, tex: TEX.S, solid: 0 },
  stone_01: { tris: 2000, tex: TEX.S, solid: 0 },
  rock_face_01: { tris: 10000, src: '2k', tex: [2048, 1024, 512], solid: 900 },
  rock_face_02: { tris: 8000, src: '2k', tex: [2048, 1024, 512], solid: 700 },
  rock_moss_set_01: { tris: 5000, main: 'rock05', modules: each(/_(rock\d+)$/) },
  coast_rocks_01: { tris: 60000, src: '2k', tex: TEX.CLIFF, normal: { etc1s: 255 }, solid: 5000 },
  coast_land_rocks_02: { tris: 22000, src: '2k', tex: TEX.CLIFF, normal: { etc1s: 255 }, solid: 2000 },
  coastal_cliff_01: { tris: 50000, src: '2k', tex: TEX.CLIFF, normal: { etc1s: 255 }, solid: 4000 },
  mountainside: { tris: 18000, src: '2k', tex: TEX.CLIFF, normal: { etc1s: 255 }, solid: 1500 },

  // ── wood
  pine_roots: { main: 'a', tris: 6000, tex: TEX.M, solid: 0, modules: each(/_(a|b)$/) },
  root_cluster_01: { tris: 12000, solid: 700 },

  // ── plants
  fern_02: { main: 'b', cut: { fern_02: 'Alpha' }, modules: each(/_([a-d])$/) },
  shrub_02: { main: 'a', cut: { shrub_02: 'Alpha' }, modules: each(/_([a-d])$/) },
  shrub_03: { main: 'a', cut: { shrub_03: 'Alpha' }, tex: [512, 512, 256], modules: each(/_([a-d])$/) },
  shrub_04: { main: 'c', cut: { shrub_04: 'Alpha' }, tris: 5000, modules: (names) => [[-1, 0.092], [0.092, 0.238], [0.238, 0.39], [0.39, 2]].map((slab, i) => ({ id: 'abcd'[i], nodes: names, slab })) },
  potted_plant_01: { cut: { potted_plant_01_leaves: 'leaves_alpha' }, tris: 14000, solid: 150, tags: ['indoor'] },
  potted_plant_04: { foliage: false, tris: 3500, tex: TEX.S, tags: ['indoor'] },
  pachira_aquatica_01: { main: 'd', tris: 10000, modules: (names) => ['a', 'b', 'c', 'd'].map((v) => ({ id: v, nodes: names.filter((n) => n.endsWith(`_bark_${v}`) || n.endsWith(`_leaves_${v}`)) })) },
  weed_plant_02: { main: 'a', cut: { weed_plant_02: 'Alpha' }, tex: TEX.S, modules: each(/_([a-e])_LOD0$/) },

  // ── industrial
  modular_factory_facade: { main: 'window_centered_large_01', tris: 4000, lods: [0.4, 0.1], tex: TEX.FACADE, normal: { rdo: 8 }, solid: 150, glass: { modular_factory_facade_windows_glass: 'opaque' }, modules: facade, tags: ['facade', 'kit'], twoSided: false },
  modular_fire_escape: { main: 'storey', tris: 7000, lods: [0.34, 0.12], near: 2.6, solid: 400, modules: fireEscape, tags: ['kit'] },
  modular_chainlink_fence: {
    main: 'panel_2m', tris: 3000, solid: 60, veil: { modular_chainlink_fence_wire: 'wire_alpha' }, tags: ['fence', 'kit'],
    modules: byPrefix({ panel_2m: /_double$/, panel_1m: /fence$/, post: /post_middle$/, post_end: /_end_01$/, post_corner: /start_01_corner_01$/, gate: /door_(frame|gate|latch)$/, corner_outer: /corner_outer$/, corner_inner: /corner_inner$/, brace: /corner_support$/ }),
  },
  modular_industrial_pipes_01: { main: 'pipe03', tris: 1400, solid: 80, modules: each(/_(pipe\d+)$/), tags: ['kit', 'pipe'] },
  modular_pipes: {
    main: 'pipe_200cm', tris: 1500, solid: 60, tags: ['kit', 'pipe'], tex: TEX.S,
    modules: each(/^(pipe_(?:40cm|100cm|200cm|chamber_large|chamber_small|junction_t|junction_x|s_curve_2|turn_long|turn_short|uturn|support|support_long|support_double|valve_large|valve_small_1|thin_200cm|thin_100cm|thin_turn_long|thin_junction_t|thin_valve_1|thin_support|to_thin))_metal$/),
  },
  modular_electricity_poles: { main: 'pole_a', tris: 6000, solid: 160, tags: ['kit', 'pole'], modules: byPrefix({ pole_a: /^preset_01/, pole_b: /^preset_02/, pole_c: /^preset_03/, pole_plain: /^pole$/, pole_large: /^pole_large$/, transformer: /^transformer_01$/ }) },
  overhead_crane: { main: 'crane', tris: 14000, solid: 700, modules: byPrefix({ crane: /overhead_crane$|_winch$/, rails: /_rails$/ }) },
  Barrel_01: { tris: 2500, solid: 80 }, Barrel_02: { tris: 2500, solid: 80 }, barrel_03: { solid: 80 },
  concrete_road_barrier: { tris: 2500, bake: true, solid: 80 }, concrete_road_barrier_02: { tris: 2500, bake: true, solid: 80 },
  wooden_crate_01: { solid: 60 }, wooden_crate_02: { solid: 60 },
  old_military_crate: { main: 'a', solid: 60, modules: (names) => ['a', 'b'].map((v) => ({ id: v, nodes: names.filter((n) => n.endsWith(`_${v}`)) })) },
  metal_trash_can: { main: 'clean', solid: 100, modules: (names) => [{ id: 'clean', nodes: names.filter((n) => !/rust/.test(n)) }, { id: 'rust', nodes: names.filter((n) => /rust/.test(n)) }] },
  propane_tank: { tex: TEX.S, erase: { propane_tank: [[286, 508, 114, 92, 0, 105]] } },
  portable_generator: { tris: 7000, drop: /_glass$/ },
  old_tyre: { tris: 2500 }, cement_bag: { solid: 40 }, cardboard_box_01: { tris: 2500, solid: 40 },
  hand_truck: { tris: 4500 },
  ladder_sectioned_01: { tris: 5000, solid: 100 },
  industrial_storage_cart: { tris: 6000 },
  exterior_aircon_unit: { main: 'clean', tex: TEX.S, origin: 'wall', solid: 60, cut: { exterior_aircon_unit_02: '01_opacity', exterior_aircon_unit_rusted_02: 'rusted_02_opacity' }, map: { exterior_aircon_unit_02: '02_diff', exterior_aircon_unit_rusted_02: 'rusted_02_diff' }, modules: (names) => [{ id: 'clean', nodes: names.filter((n) => !/rusted/.test(n)) }, { id: 'rusted', nodes: names.filter((n) => /rusted/.test(n)) }] },
  utility_box_01: { solid: 60 },
  power_box_01: { origin: 'wall', solid: 40, tex: TEX.S },
  rollershutter_door: { main: 'clean', origin: 'wall', solid: 40, modules: (names) => [{ id: 'clean', nodes: names.filter((n) => !/graffiti/.test(n)) }, { id: 'graffiti', nodes: names.filter((n) => /graffiti/.test(n)) }] },
  large_iron_gate: { tris: 14000, solid: 400 },
  security_camera_01: { origin: 'wall', tex: TEX.S, solid: 60, tris: 3500, glass: { security_camera_01_glass: 'opaque' } },
  flood_lights: {
    main: 'standing_double_a', tris: 5000, solid: 120, tags: ['light'], glass: { flood_lights_glass: 0.25 }, drop: /cable|curve|plug/,
    modules: byPrefix({ floor_double_a: /floor_double_a/, floor_double_b: /floor_double_b/, floor_single_a: /floor_single_a/, floor_single_b: /floor_single_b/, floor_single_c: /floor_single_(handle|light)_c/, standing_double_a: /standing_double_a/, standing_double_b: /standing_double_b/, standing_double_c: /standing_double_c/, standing_single: /standing_single/, wall: /_wall_/ }),
  },
  hanging_industrial_lamp: { origin: 'top', solid: 60, tags: ['light', 'ceiling'], glass: { hanging_industrial_lamp_glass: 0.18 } },
  mounted_fluorescent_lights: { main: 'b', origin: 'top', tris: 1500, solid: 0, tex: TEX.S, tags: ['light', 'ceiling'], modules: each(/_([a-g])$/) },
  modular_airduct_rectangular_01: { main: 'double_01', tris: 1800, solid: 60, tags: ['kit', 'duct'], modules: each(/_01_((?:single|double|tripple|corner|bend|transition_double|splitter|half|connector|vent|vent_closed|brace_wire)_\d+)$/) },
  worn_metal_rack: { tris: 5000 }, steel_frame_shelves_01: { tris: 4000, scale: 0.1 },
  tool_cart: { tris: 6000 },
  plastic_crate_01: { tris: 4000, solid: 60, permissive: true, erase: { plastic_crate_01: [[642, 292, 46, 98], [656, 970, 98, 50]] } },
  plastic_jerrycan: { tris: 2500, tex: TEX.S, solid: 60 }, metal_jerrycan: { tris: 2500, tex: TEX.S, solid: 60 },
  trashbag: { tris: 2500, solid: 60 },
  drill_press_01: { tris: 8000, solid: 250 },

  // ── urban
  modular_urban_apartments_facade: { main: 'window_centered_large_01', tris: 5000, lods: [0.4, 0.1], tex: TEX.FACADE, normal: { rdo: 8 }, solid: 150, glass: { modular_urban_apartments_facade_glass: [0.1, 0.105, 0.115] }, modules: facade, tags: ['facade', 'kit'], twoSided: false },
  street_lamp_01: { tris: 7000, glass: { street_lamp_01_glass: 0.3 }, tags: ['light'] },
  street_lamp_02: { tris: 6000, glass: { street_lamp_02_glass: 0.3 }, tags: ['light'] },
  fire_hydrant: { main: 'clean', tris: 5000, solid: 150, modules: (names) => [{ id: 'clean', nodes: names.filter((n) => !/aged/.test(n)) }, { id: 'aged', nodes: names.filter((n) => /aged/.test(n)) }] },
  covered_car: { tris: 7000, solid: 300 },
  modular_street_seating: { main: 'bench', tris: 5000, solid: 80, modules: streetSeating },
  painted_wooden_bench: { solid: 60 }, wooden_picnic_table: { tris: 5000 }, planter_box_01: { solid: 60 }, planter_box_02: { solid: 60 },
  water_manhole_cover: { tris: 2500, tex: TEX.M, solid: 0 },
  ocean_buoy: { tris: 6000 }, lateral_sea_marker: { tris: 7000 },
  lifebuoy: { tris: 3000, tex: TEX.S, solid: 120 },
  modular_wooden_pier: { main: 'section_02', tris: 6000, tex: TEX.L, normal: { rdo: 7 }, solid: 400, tags: ['kit', 'pier'], modules: (names) => each(/_(section_\d+|planks|poles)$/)(names).map((m) => ({ ...m, ...PIER[m.id] })) },
  dutch_ship_medium: { tris: 26000, tex: TEX.L, normal: { rdo: 7 }, solid: 2500, origin: 'keep', cut: { dutch_ship_medium_sails: 'sails_alpha' }, twoSidedMaterials: /sails/ },

  // ── indoor
  sofa_03: { cut: { sofa_03_fringe: 'opacity' } },
  dining_chair_02: { tris: 4500 }, WoodenChair_01: { tris: 4500 },
  book_encyclopedia_set_01: { tris: 5000, solid: 0 },
  modern_ceiling_lamp_01: { origin: 'top', tags: ['light', 'ceiling'], solid: 60 },
  ceiling_fan: { origin: 'top', tags: ['ceiling'], solid: 150 },
  wall_clock: { origin: 'wall', tex: TEX.S, solid: 0, drop: /_glass$/, erase: { wall_clock: [[250, 608, 60, 54]] } },
  hanging_picture_frame_01: { origin: 'wall', solid: 0, drop: /_glass$/, paint: { hanging_picture_frame_01_artwork: PRINT } },
  Television_01: { erase: { Television_01: [[380, 706, 102, 30], [508, 776, 26, 73], [854, 53, 25, 63]] } },
  fancy_picture_frame_01: { origin: 'wall', solid: 0 },
  dartboard: { origin: 'wall', solid: 0 },
  electric_stove: { glass: { electric_stove_glass: 'opaque' } },
  vintage_microwave: { glass: { vintage_microwave_glass: 'opaque' }, scale: 0.5, erase: { vintage_microwave: [[46, 246, 96, 16]] } },
  classic_laptop: { scale: 0.52, solid: 60 },
  throw_pillows_01: { main: 'pillow01', tris: 2000, solid: 60, modules: each(/_(pillow\d+)$/) },
  ceramic_vase_01: { tris: 2500, tex: TEX.S },
  football: { main: 'inflated', tris: 2000, tex: TEX.S, solid: 80, modules: each(/_(inflated|deflated)$/) },
  boombox: { cut: { boombox_speakers: 'speakers_opacity' }, solid: 60, erase: { boombox: [[13, 116, 28, 18], [552, 380, 128, 132, -190, 0]] } },
  gamepad: { scale: 0.38, tris: 2500, tex: TEX.S, solid: 0 },
  cassette_player: { glass: { cassette_player_flap: 'opaque' }, erase: { cassette_player_body: [[382, 795, 158, 22, 0, 22]] }, tris: 2000, tex: TEX.S, solid: 0 },
  food_apple_01: { tris: 1000, tex: TEX.S, solid: 0 },
  wooden_bowl_01: { tris: 1500, tex: TEX.S, solid: 0 },
  garden_gnome: { tris: 3500, solid: 100 },
  modern_wooden_cabinet: { drop: /_door_r$|_path_/ },
  desk_lamp_arm_01: { tags: ['light'] },
};
