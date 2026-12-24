import type { InputFrame } from '../../core/types';
import type { IconName } from '../kit';

export const deviceIcon = (s: InputFrame['source']): IconName => ({ radio: 'controller', gamepad: 'gamepad', keyboard: 'keyboard', mouse: 'keyboard', touch: 'touch', none: 'keyboard' } as const)[s];
