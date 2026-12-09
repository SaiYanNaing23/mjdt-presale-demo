import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';

const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxPhotoSize = 20 * 1024 * 1024;
const avatarSize = 256;

async function preparePhoto(file: File) {
  if (!supportedTypes.includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.');
  if (file.size > maxPhotoSize) throw new Error('Choose an image up to 20 MB.');

  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();

    const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
    if (!cropSize) throw new Error('This image has no visible pixels.');
    const size = Math.min(cropSize, avatarSize);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image rendering is unavailable.');

    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    context.drawImage(
      image, (image.naturalWidth - cropSize) / 2, (image.naturalHeight - cropSize) / 2,
      cropSize, cropSize, 0, 0, size, size,
    );
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    throw new Error('This photo couldn’t be opened. Try another image.');
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function EmployeeProfilePhotoField({ initialPhoto, preparing, onPreparingChange }: {
  initialPhoto: string;
  preparing: boolean;
  onPreparingChange: (preparing: boolean) => void;
}) {
  const [photo, setPhoto] = useState(initialPhoto);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const hintId = useId();

  useEffect(() => () => { requestRef.current += 1; }, []);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const request = ++requestRef.current;
    setError('');
    onPreparingChange(true);
    try {
      const prepared = await preparePhoto(file);
      if (request === requestRef.current) setPhoto(prepared);
    } catch (cause) {
      if (request === requestRef.current) {
        input.value = '';
        setError(cause instanceof Error ? cause.message : 'Try another image.');
      }
    } finally {
      if (request === requestRef.current) onPreparingChange(false);
    }
  }

  function removePhoto() {
    requestRef.current += 1;
    if (inputRef.current) inputRef.current.value = '';
    setPhoto('');
    setError('');
    onPreparingChange(false);
  }

  return <div className="flex items-start gap-3 rounded-lg border border-line bg-background p-3">
    <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-light text-brand sm:size-14">
      {photo ? <img src={photo} alt="Profile photo preview" className="size-full object-cover" /> : <ImagePlus size={20} aria-hidden="true" />}
    </div>
    <div className="min-w-0 flex-1 space-y-2">
      <label className="grid gap-2 text-sm font-semibold text-ink">
        <span>Profile photo</span>
        <Input ref={inputRef} type="file" accept={supportedTypes.join(',')} aria-describedby={hintId} onChange={choosePhoto}
          className="h-auto min-h-9 min-w-0 border-line bg-surface px-2 py-1 text-xs font-normal file:mr-2 file:rounded file:bg-brand-light file:px-2 file:py-1 file:text-xs file:text-brand focus-visible:ring-sidebar-ring" />
      </label>
      <input type="hidden" name="photo" value={photo} />
      <p id={hintId} className="text-xs text-ink/70">JPG, PNG, or WebP up to 20 MB.</p>
      {preparing && <p className="text-xs text-ink/70" role="status">Preparing photo…</p>}
      {error && <p className="text-xs text-red-700" role="alert">{error}</p>}
      {photo && <Button type="button" variant="outline" size="sm" className="border-red-200 bg-surface text-red-700 hover:bg-red-50 focus-visible:ring-sidebar-ring" onClick={removePhoto}>Remove photo</Button>}
    </div>
  </div>;
}
