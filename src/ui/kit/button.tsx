import type { ComponentChildren, Ref, TargetedMouseEvent } from 'preact';
import { bus } from '../../core/events';
import { Icon, type IconName } from './icons';

export interface ButtonProps {
  children?: ComponentChildren;
  /** primary: the one main action (yellow). plate: white, second in rank. solid: default. ghost: no surface until hovered. danger: destroys something. */
  variant?: 'primary' | 'plate' | 'solid' | 'ghost' | 'danger';
  size?: 's' | 'm' | 'l';
  icon?: IconName;
  /** Icon after the text. */
  iconEnd?: IconName;
  onClick?: (e: TargetedMouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  /** Fills the width of its container. */
  block?: boolean;
  /** Which sound a click makes. */
  sound?: 'click' | 'confirm' | 'back' | 'none';
  autoFocus?: boolean;
  class?: string;
  title?: string;
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  'aria-label'?: string;
  'aria-pressed'?: boolean;
  'aria-expanded'?: boolean;
  'aria-describedby'?: string;
}

export const clickSound = (s: ButtonProps['sound'] = 'click') => { if (s !== 'none') bus.emit(`ui:${s}`); };
export const hoverSound = () => bus.emit('ui:hover');

export function Button({ children, variant = 'solid', size = 'm', icon, iconEnd, onClick, block, sound, autoFocus, class: cls, ...rest }: ButtonProps) {
  return (
    <button type="button" class={`k-btn k-btn-${variant} k-btn-${size} ${block ? 'k-btn-block' : ''} ${cls ?? ''}`} data-autofocus={autoFocus || undefined}
      onPointerEnter={hoverSound} onClick={(e) => { clickSound(sound ?? (variant === 'primary' ? 'confirm' : 'click')); onClick?.(e); }} {...rest}>
      {icon && <Icon name={icon} />}
      {children !== undefined && <span>{children}</span>}
      {iconEnd && <Icon name={iconEnd} />}
    </button>
  );
}

/** Square button with only an icon. `label` is read by screen readers and shown as a tooltip. */
export function IconButton({ icon, label, active, size = 'm', variant = 'ghost', class: cls, ...rest }: Omit<ButtonProps, 'children' | 'iconEnd' | 'block' | 'aria-label'> & { icon: IconName; label: string; active?: boolean }) {
  return <Button icon={icon} size={size} variant={active ? 'plate' : variant} class={`k-btn-icon ${cls ?? ''}`} title={label} aria-label={label} aria-pressed={active} {...rest} />;
}
