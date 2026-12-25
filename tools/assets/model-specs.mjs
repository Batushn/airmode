// How each model of the catalog is processed. Everything not listed here follows the defaults of its group.
//
// tris      triangle budget of LOD0 (fewer when the surface does not need them)
// tex       [albedo, normal, arm] resolution
// src       resolution of the source textures
// bake      rebake the normal map for the simplified mesh (scans with a unique unwrap)
// solid     triangles of the collision mesh, 0 = none (the bounding box is good enough, or you fly through)
// origin    bottom (default) | top (hangs from a ceiling) | wall (centre bottom of the back plane) | keep
// scale     corrects sources that are not in real size
// glass     { material: alpha } plain transparent glass, `opaque` = dark reflecting pane
// cut       { material: alpha map of the API } alpha tested
// veil      the same, blended: wire mesh
// drop      node or material names (RegExp) that are left out
// modules   (names) => [{ id, nodes, main?, ... }] splits a kit; every field above can be overridden per module
export const TEX = { S: [512, 512, 256], M: [1024, 512, 512], L: [1024, 1024, 512], XL: [2048, 2048, 1024], FACADE: [1024, 1024, 512] };

export const GROUPS = {
  rocks: { tris: 6000, tex: TEX.L, bake: true, solid: 500, tags: ['rock', 'nature'], twoSided: false },
  wood: { tris: 6000, tex: TEX.L, bake: true, solid: 400, tags: ['wood', 'nature'], twoSided: false },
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
    const [, row, rest] = m, short = rest.replace(/^standard_standard(_01)?$/, '').replace(/^standard_(?=corner|angled)/, '').replace(/^01$/, '').replace(/_0(1\d)$/, '_$1');
    const id = row === 'wall' ? short || 'wall' : [row, short].filter(Boolean).join('_');
    list.push({ id, nodes: row === 'wall' && names.includes(rest) ? [n, rest] : [n], pivot: { row, suffix: rest }, ...(row === 'wall' ? {} : { solid: 0 }) });
  }
  return list;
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
  coast_rocks_01: { tris: 60000, src: '2k', tex: [2048, 2048, 512], solid: 5000 },
  coast_land_rocks_02: { tris: 22000, src: '2k', tex: [2048, 2048, 512], solid: 2000 },
  coastal_cliff_01: { tris: 50000, src: '2k', tex: [2048, 2048, 512], solid: 4000 },
  mountainside: { tris: 18000, src: '2k', tex: [2048, 2048, 512], solid: 1500 },

  // ── wood
  pine_roots: { main: 'a', tris: 6000, solid: 0, modules: each(/_(a|b)$/) },
  root_cluster_01: { tris: 12000, solid: 700 },

  // ── plants
  fern_02: { main: 'b', cut: { fern_02: 'Alpha' }, modules: each(/_([a-d])$/) },
  shrub_02: { main: 'a', cut: { shrub_02: 'Alpha' }, modules: each(/_([a-d])$/) },
  shrub_03: { main: 'a', cut: { shrub_03: 'Alpha' }, tex: [512, 512, 256], modules: each(/_([a-d])$/) },
  shrub_04: { cut: { shrub_04: 'Alpha' }, tris: 12000 },
  potted_plant_01: { cut: { potted_plant_01_leaves: 'leaves_alpha' }, tris: 14000, solid: 150, tags: ['indoor'] },
  potted_plant_04: { foliage: false, tris: 3500, tex: TEX.S, tags: ['indoor'] },
  pachira_aquatica_01: { main: 'd', tris: 10000, modules: (names) => ['a', 'b', 'c', 'd'].map((v) => ({ id: v, nodes: names.filter((n) => n.endsWith(`_bark_${v}`) || n.endsWith(`_leaves_${v}`)) })) },
  weed_plant_02: { main: 'a', cut: { weed_plant_02: 'Alpha' }, tex: TEX.S, modules: each(/_([a-e])_LOD0$/) },

  // ── industrial
  modular_factory_facade: { main: 'window_centered_large_01', tris: 4000, tex: TEX.FACADE, solid: 150, glass: { modular_factory_facade_windows_glass: 'opaque' }, modules: facade, tags: ['facade', 'kit'], twoSided: false },
  modular_fire_escape: { main: 'storey', tris: 7000, origin: 'keep', solid: 400, modules: byPrefix({ storey: /platform_middle|railing_middle|stairs/, bottom: /platform_bottom|railing_bottom/, ladder: /ladder/, landing: /platform_middle|platform_railing/ }) },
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
  propane_tank: { tex: TEX.S },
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
  worn_metal_rack: { tris: 5000 }, steel_frame_shelves_01: { tris: 4000 },
  tool_cart: { tris: 6000 },
  plastic_crate_01: { tris: 4000, solid: 60 },
  plastic_jerrycan: { tris: 2500, tex: TEX.S, solid: 60 }, metal_jerrycan: { tris: 2500, tex: TEX.S, solid: 60 },
  trashbag: { tris: 2500, solid: 60 },
  drill_press_01: { tris: 8000, solid: 250 },

  // ── urban
  modular_urban_apartments_facade: { main: 'window_centered_large_01', tris: 5000, tex: TEX.FACADE, solid: 150, glass: { modular_urban_apartments_facade_glass: 'opaque' }, modules: facade, tags: ['facade', 'kit'], twoSided: false },
  street_lamp_01: { tris: 7000, glass: { street_lamp_01_glass: 0.3 }, tags: ['light'] },
  street_lamp_02: { tris: 6000, glass: { street_lamp_02_glass: 0.3 }, tags: ['light'] },
  fire_hydrant: { main: 'clean', tris: 5000, solid: 150, modules: (names) => [{ id: 'clean', nodes: names.filter((n) => !/aged/.test(n)) }, { id: 'aged', nodes: names.filter((n) => /aged/.test(n)) }] },
  covered_car: { tris: 7000, solid: 300 },
  modular_street_seating: {
    main: 'bench', tris: 5000, solid: 80,
    modules: byPrefix({ bench: /^(crossbar|legs_double|legs_single|suspended_support_01|back_support_[rl]|arm_rest_0[12]|seat|seat_back)$/, bench_plain: /^(legs_double|suspended_support_02|seat_bench)$/ }),
  },
  painted_wooden_bench: { solid: 60 }, wooden_picnic_table: { tris: 5000 }, planter_box_01: { solid: 60 }, planter_box_02: { solid: 60 },
  water_manhole_cover: { tris: 2500, tex: TEX.M, solid: 0 },
  ocean_buoy: { tris: 6000 }, lateral_sea_marker: { tris: 7000 },
  lifebuoy: { tris: 3000, tex: TEX.S, solid: 120 },
  modular_wooden_pier: { main: 'section_02', tris: 6000, tex: TEX.L, solid: 400, origin: 'keep', tags: ['kit', 'pier'], modules: each(/_(section_\d+|planks|poles)$/) },
  dutch_ship_medium: { tris: 26000, tex: TEX.L, solid: 2500, origin: 'keep', cut: { dutch_ship_medium_sails: 'sails_alpha' }, twoSidedMaterials: /sails/ },

  // ── indoor
  sofa_03: { cut: { sofa_03_fringe: 'opacity' } },
  dining_chair_02: { tris: 4500 }, WoodenChair_01: { tris: 4500 },
  book_encyclopedia_set_01: { tris: 5000, solid: 40 },
  modern_ceiling_lamp_01: { origin: 'top', tags: ['light', 'ceiling'], solid: 60 },
  ceiling_fan: { origin: 'top', tags: ['ceiling'], solid: 150 },
  wall_clock: { origin: 'wall', tex: TEX.S, solid: 0, drop: /_glass$/ },
  hanging_picture_frame_01: { origin: 'wall', solid: 0, drop: /_glass$/ },
  fancy_picture_frame_01: { origin: 'wall', solid: 0 },
  dartboard: { origin: 'wall', solid: 0 },
  electric_stove: { glass: { electric_stove_glass: 'opaque' } },
  vintage_microwave: { glass: { vintage_microwave_glass: 'opaque' }, scale: 0.5 },
  classic_laptop: { scale: 0.52, solid: 60 },
  throw_pillows_01: { main: 'pillow01', tris: 2000, solid: 60, modules: each(/_(pillow\d+)$/) },
  ceramic_vase_01: { tris: 2500, tex: TEX.S },
  football: { main: 'inflated', tris: 2000, tex: TEX.S, solid: 80, modules: each(/_(inflated|deflated)$/) },
  boombox: { cut: { boombox_speakers: 'speakers_opacity' }, solid: 60 },
  gamepad: { scale: 0.38, tris: 2500, tex: TEX.S, solid: 0 },
  cassette_player: { glass: { cassette_player_flap: 'opaque' }, tris: 2000, tex: TEX.S, solid: 0 },
  food_apple_01: { tris: 1000, tex: TEX.S, solid: 0 },
  wooden_bowl_01: { tris: 1500, tex: TEX.S, solid: 0 },
  garden_gnome: { tris: 3500, solid: 100 },
  modern_wooden_cabinet: { drop: /_door_r$|_path_/ },
  desk_lamp_arm_01: { tags: ['light'] },
};
