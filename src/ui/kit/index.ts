// The AIRMODE component kit. Import everything from here: `import { Button, Slider } from '../kit'`.
// Tokens live in ../theme.css. All sizes are rem, all kit rules sit in the cascade layer `am-kit`, so plain screen CSS overrides them.
// Everything has to be inside an element with class "am" (mountUi creates it); panels that should catch the pointer need `data-hit`.
import '../theme.css';
import './kit.css';

export { Button, IconButton, clickSound, hoverSound, type ButtonProps } from './button';
export { Icon, iconNames, type IconName } from './icons';
export { Field, NumberField, Slider, Toggle, SegmentedControl, Select, TextField, ColorField, snapTo, type FieldProps, type NumberFieldProps, type SliderProps, type Option } from './inputs';
export { Tabs, Card, Tag, Specs, EmptyState, Stars, Meter, Progress, List, Dialog, confirm, toast, KitHost, Tooltip, KeyHint, type TabItem, type ListItem, type DialogProps, type ToastOptions, type HintKey } from './layout';
export { decimal, unitFirst, withUnit } from './units';
export { Graph, type GraphProps, type GraphSeries, type GraphAxis, type GraphMarker, type GraphBand } from './graph';
export { inputDevice, navEnabled, installNav, onBack, goBack, focusFirst, moveFocus, activate, pushLayer, padKind, type InputDevice, type Direction } from './nav';
