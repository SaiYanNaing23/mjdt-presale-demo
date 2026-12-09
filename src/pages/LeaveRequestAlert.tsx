import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from '../components/ui';

export function LeaveRequestAlert({ error, onClose, title = 'Unable to save leave request' }: {
  error: string;
  onClose: () => void;
  title?: string;
}) {
  return <DialogPrimitive.Root open={Boolean(error)} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay !z-[82]" />
      <DialogPrimitive.Content role="alertdialog" className="dialog-content !z-[83] !max-w-sm"
        onPointerDownOutside={event => event.preventDefault()}>
        <DialogPrimitive.Title className="dialog-title">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Description className="dialog-description" role="alert">{error}</DialogPrimitive.Description>
        <div className="modal-actions">
          <DialogPrimitive.Close asChild><Button>OK</Button></DialogPrimitive.Close>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
