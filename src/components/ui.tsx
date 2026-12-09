import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Slot } from '@radix-ui/react-slot';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';

export function Button({ className, variant = 'default', size = 'default', asChild, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'outline' | 'ghost' | 'danger'; size?: 'default' | 'sm' | 'icon'; asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn('button', `button-${variant}`, size !== 'default' && `button-${size}`, className)} {...props} />;
}

export function Badge({ children, tone = 'green' }: { children: React.ReactNode; tone?: 'green' | 'orange' | 'purple' | 'gray' | 'red' }) {
  return <span className={cn('badge', `badge-${tone}`)}><span className="badge-dot" />{children}</span>;
}

export function Avatar({ name, photo, index = 0, small = false }: { name: string; photo?: string; index?: number; small?: boolean }) {
  const [failedPhoto, setFailedPhoto] = React.useState<string>();
  const initials = name.split(' ').slice(0, 2).map(part => part[0]).join('');

  return <span className={cn('avatar', `avatar-${index % 6}`, small && 'avatar-small')} aria-hidden="true">
    {photo && photo !== failedPhoto
      ? <img key={photo} src={photo} alt="" className="size-full rounded-full object-cover" onError={() => setFailedPhoto(photo)} />
      : initials}
  </span>;
}

export function Modal({ open, onOpenChange, title, description, children, className, onEscapeKeyDown, onCloseAutoFocus }: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  title: string;
  description: string;
  children: React.ReactNode;
  className?: string;
  onEscapeKeyDown?: React.ComponentProps<typeof DialogPrimitive.Content>['onEscapeKeyDown'];
  onCloseAutoFocus?: React.ComponentProps<typeof DialogPrimitive.Content>['onCloseAutoFocus'];
}) {
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay" />
      <DialogPrimitive.Content className={cn('dialog-content', className)} onEscapeKeyDown={onEscapeKeyDown}
        onCloseAutoFocus={onCloseAutoFocus}>
        <DialogPrimitive.Title className="dialog-title">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Description className="dialog-description">{description}</DialogPrimitive.Description>
        <DialogPrimitive.Close className="dialog-close" aria-label="Close dialog"><X size={18} /></DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><span className="empty-icon">✓</span><h3>{title}</h3><p>{description}</p></div>;
}
