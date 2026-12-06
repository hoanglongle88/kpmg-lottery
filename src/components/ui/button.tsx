import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'default' | 'sm' | 'icon';
};

export function Button({ className, variant = 'primary', size = 'default', ...props }: ButtonProps) {
  return <button className={cn('button', `button--${variant}`, `button--${size}`, className)} {...props} />;
}
