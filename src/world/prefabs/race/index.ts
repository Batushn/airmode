// Race and training equipment. Ids:
//   gates     gate_5ft gate_7x6 gate_champ gate_double gate_ladder gate_dive gate_tower_dive gate_hurdle gate_hoop gate_whoop_hoop gate_whoop_arch
//             gate_led_rect gate_led_hex gate_led_circle tunnel_led gate_inflatable finish_arch
//   turns     flag_feather flag_corner pylon pylon_air (their opening is a virtual 5 m wide plane next to the pole, see the parameter `side`)
//   field     truss start_podium pad_launch barrier_tape safety_net crowd_barrier banner cone tyre_stack hay_bale wind_sock pilot_tent gear_table
//             race_generator spectator_stand scoreboard light_tower
//   training  pad_landing target_rings training_ring hover_box float_number
import { registerPrefabs } from '../registry';
import { FIELD } from './field';
import { FLAGS } from './flags';
import { GATES } from './gates';
import { LED } from './led';

export const RACE_PREFABS = [...GATES, ...LED, ...FLAGS, ...FIELD];
registerPrefabs(RACE_PREFABS);
