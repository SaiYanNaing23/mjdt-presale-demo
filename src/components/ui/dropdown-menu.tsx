import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { cn } from '../../lib/utils';

// Shadcn Base UI dropdown menu with the workspace's Tailwind theme tokens.
function DropdownMenu(props: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({ align = 'start', side = 'bottom', sideOffset = 4, container, className, ...props }:
  Omit<MenuPrimitive.Popup.Props, 'className'> & Pick<MenuPrimitive.Positioner.Props, 'align' | 'side' | 'sideOffset'>
  & Pick<MenuPrimitive.Portal.Props, 'container'> & { className?: string }) {
  return <MenuPrimitive.Portal container={container}>
    <MenuPrimitive.Positioner align={align} side={side} sideOffset={sideOffset} collisionPadding={8} className="isolate z-50 outline-none">
      <MenuPrimitive.Popup data-slot="dropdown-menu-content"
        className={cn('min-w-36 max-h-[var(--available-height)] max-w-[var(--available-width)] overflow-auto rounded-lg border border-line bg-surface p-1 text-ink shadow-md outline-none', className)}
        {...props} />
    </MenuPrimitive.Positioner>
  </MenuPrimitive.Portal>;
}

function DropdownMenuItem({ className, ...props }: Omit<MenuPrimitive.Item.Props, 'className'> & { className?: string }) {
  return <MenuPrimitive.Item data-slot="dropdown-menu-item"
    className={cn('flex cursor-default select-none items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-brand-light data-[highlighted]:text-brand data-[disabled]:pointer-events-none data-[disabled]:opacity-50', className)}
    {...props} />;
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger };
