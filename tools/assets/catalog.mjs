// What the asset pipeline fetches from Poly Haven (all CC0) and at which quality. Ids are Poly Haven slugs.
// Other modules may rely on every id listed here.
export const TEXTURES = {
  // 2k: large surfaces seen at grazing angles
  terrain2k: ['leafy_grass', 'aerial_grass_rock', 'sparse_grass', 'withered_grass', 'forrest_ground_01', 'forest_leaves_02', 'dry_ground_rocks', 'rocky_terrain_02',
    'gravel_ground_01', 'red_laterite_soil_stones', 'sand_01', 'coast_sand_rocks_02', 'snow_02', 'rock_face_03', 'cliff_side', 'rock_wall_10', 'red_sandstone_wall',
    'quarry_wall', 'dirt_floor', 'asphalt_02', 'worn_asphalt', 'aerial_beach_01', 'snow_field_aerial'],
  // 1k
  ground1k: ['grass_path_2', 'brown_mud_leaves_01', 'mud_cracked_dry_03', 'wood_chip_path', 'dry_riverbed_rock', 'asphalt_track', 'clean_asphalt', 'gravel_floor',
    'cobblestone_floor_04', 'brick_pavement_02', 'concrete_pavers', 'rubberized_track', 'snow_floor', 'muddy_tracks'],
  concrete1k: ['concrete_wall_008', 'concrete_wall_001', 'damaged_concrete_floor', 'garage_floor', 'concrete_floor_worn_001', 'hangar_concrete_floor', 'concrete_slab_wall',
    'concrete_moss', 'cracked_concrete', 'preconcrete_wall_001', 'painted_concrete', 'concrete_block_wall', 'anti_slip_concrete'],
  wall1k: ['red_brick', 'worn_brick_wall', 'broken_brick_wall', 'painted_worn_brick', 'brick_wall_10', 'worn_cracked_plaster', 'white_plaster_02', 'beige_wall_001',
    'peeling_painted_wall', 'rock_wall_08', 'castle_brick_07', 'square_tiled_wall'],
  metal1k: ['corrugated_iron_02', 'rusty_corrugated_iron', 'container_side', 'green_metal_rust', 'rusty_metal_02', 'metal_plate', 'blue_metal_plate', 'metal_grate_rusty',
    'box_profile_metal_sheet', 'factory_wall', 'painted_metal_shutter', 'rust_coarse_01'],
  wood1k: ['wood_planks_grey', 'weathered_planks', 'oriented_strand_board', 'plywood', 'raw_plank_wall', 'wood_floor_deck', 'herringbone_parquet', 'laminate_floor_02',
    'oak_veneer_01', 'black_walnut_veneer_01', 'bark_brown_02', 'pine_bark', 'bark_willow', 'wood_table_001'],
  misc1k: ['clay_roof_tiles_02', 'roof_slates_02', 'bitumen', 'dirty_carpet', 'hessian_230', 'poly_wool_herringbone', 'denim_fabric', 'leather_white', 'brown_leather',
    'rubber_tiles', 'interior_tiles', 'marble_tiles', 'climbing_wall', 'terrazzo_tiles', 'wool_boucle'],
};

export const SKIES = {
  noon_clouds: 'kloofendal_48d_partly_cloudy_puresky',
  clear_morning: 'kloofendal_43d_clear_puresky',
  summer_field: 'sunflowers_puresky',
  high_clouds: 'table_mountain_1_puresky',
  autumn: 'autumn_field_puresky',
  golden_hour: 'table_mountain_2_puresky', // the first choice, qwantani_late_afternoon, is a plain midday-looking gradient
  sunset: 'kloppenheim_06_puresky', // instead of qwantani_sunset: real evening clouds
  red_sunset: 'belfast_sunset_puresky',
  industrial_sunset: 'industrial_sunset_puresky',
  overcast: 'kloofendal_overcast_puresky',
  misty: 'kloofendal_misty_morning_puresky',
  dawn: 'qwantani_dawn_puresky',
  dusk: 'qwantani_dusk_2_puresky',
  night: 'kloppenheim_02_puresky', // instead of qwantani_night, which has a huge glow of floodlights on the horizon
  cloudy_night: 'kloppenheim_07_puresky',
  moonrise: 'qwantani_moonrise_puresky',
  snow: 'snow_field_puresky',
  desert: 'syferfontein_18d_clear_puresky',
};

/** Light environments of closed rooms, from interior photographs. `studio` is generated, see studio.mjs. */
export const ROOMS = {
  indoor_day: 'lebombo',
  indoor_warm: 'lythwood_room',
  indoor_night: 'fireplace',
  indoor_hall: 'small_hangar_01',
  indoor_parking: 'parking_garage',
};

export const MODELS = {
  rocks: ['boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_05', 'namaqualand_cliff_02', 'rock_07', 'rock_09', 'rock_face_01', 'rock_face_02', 'rock_moss_set_01',
    'coast_rocks_01', 'coast_land_rocks_02', 'coastal_cliff_01', 'mountainside', 'stone_01'],
  wood: ['dead_tree_trunk', 'dead_tree_trunk_02', 'tree_stump_01', 'tree_stump_02', 'pine_roots', 'root_cluster_01'],
  plants: ['fern_02', 'shrub_02', 'shrub_03', 'shrub_04', 'potted_plant_01', 'potted_plant_04', 'pachira_aquatica_01', 'weed_plant_02'],
  industrial: ['modular_factory_facade', 'modular_fire_escape', 'modular_chainlink_fence', 'modular_industrial_pipes_01', 'modular_pipes', 'modular_electricity_poles',
    'overhead_crane', 'Barrel_01', 'Barrel_02', 'barrel_03', 'concrete_road_barrier', 'concrete_road_barrier_02', 'wooden_crate_01', 'wooden_crate_02', 'old_military_crate',
    'metal_trash_can', 'propane_tank', 'portable_generator', 'old_tyre', 'cement_bag', 'cardboard_box_01', 'hand_truck', 'ladder_sectioned_01', 'metal_tool_chest',
    'industrial_storage_cart', 'exterior_aircon_unit', 'utility_box_01', 'power_box_01', 'rollershutter_door', 'large_iron_gate', 'security_camera_01', 'flood_lights',
    'hanging_industrial_lamp', 'mounted_fluorescent_lights', 'modular_airduct_rectangular_01', 'worn_metal_rack', 'steel_frame_shelves_01', 'tool_cart', 'plastic_crate_01',
    'plastic_jerrycan', 'metal_jerrycan', 'trashbag', 'drill_press_01'],
  urban: ['modular_urban_apartments_facade', 'street_lamp_01', 'street_lamp_02', 'fire_hydrant', 'covered_car', 'modular_street_seating', 'painted_wooden_bench',
    'planter_box_01', 'planter_box_02', 'wooden_picnic_table', 'water_manhole_cover', 'ocean_buoy', 'lateral_sea_marker', 'lifebuoy', 'modular_wooden_pier', 'dutch_ship_medium'],
  indoor: ['Sofa_01', 'sofa_02', 'sofa_03', 'ArmChair_01', 'modern_arm_chair_01', 'CoffeeTable_01', 'modern_coffee_table_01', 'WoodenTable_01', 'dining_table', 'dining_chair_02',
    'WoodenChair_01', 'Shelf_01', 'wooden_bookshelf_worn', 'wooden_display_shelves_01', 'book_encyclopedia_set_01', 'Television_01', 'desk_lamp_arm_01',
    'modern_ceiling_lamp_01', 'ceiling_fan', 'wall_clock', 'hanging_picture_frame_01', 'fancy_picture_frame_01', 'metal_office_desk', 'drawer_cabinet', 'classic_laptop',
    'electric_stove', 'vintage_microwave', 'wooden_stool_01', 'bar_chair_round_01', 'throw_pillows_01', 'ceramic_vase_01', 'football', 'boombox', 'gamepad', 'cassette_player',
    'food_apple_01', 'wooden_bowl_01', 'side_table_01', 'ClassicNightstand_01', 'modern_wooden_cabinet', 'garden_gnome', 'dartboard'],
};
