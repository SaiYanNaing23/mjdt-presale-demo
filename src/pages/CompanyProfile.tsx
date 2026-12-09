import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import {
  companyAttachmentTypes, companyFileExtension, companyLogoExtensions, maxCompanyAttachmentBytes,
  maxCompanyLogoBytes, maxCompanyLogoDataLength, type CompanyProfile, type CompanyProfileAttachment,
} from '../companyProfile';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { downloadBlob } from '../lib/utils';

const attachmentExtensions = Object.keys(companyAttachmentTypes).join(',');
const fileInputClass = 'h-auto min-h-9 min-w-0 bg-surface py-1.5 font-normal file:mr-2 file:rounded file:bg-brand-light file:px-2 file:py-1 file:text-brand';

async function prepareLogo(file: File) {
  if (!companyLogoExtensions.includes(companyFileExtension(file.name))) {
    throw new Error('Choose a JPG, PNG, GIF, BMP, or WebP image.');
  }
  if (file.size === 0 || file.size > maxCompanyLogoBytes) throw new Error('Choose an image up to 20 MB.');

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image preview is unavailable in this browser.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const logo = canvas.toDataURL('image/webp', 0.9);
    if (logo.length > maxCompanyLogoDataLength) throw new Error('Choose a smaller logo for browser storage.');
    return logo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function prepareAttachment(file: File): Promise<CompanyProfileAttachment> {
  if (!Object.hasOwn(companyAttachmentTypes, companyFileExtension(file.name))) throw new Error('Choose a PDF, DOCX, XLS, or XLSX file.');
  if (file.size === 0 || file.size > maxCompanyAttachmentBytes) throw new Error('Choose a document up to 1 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let content = '';
  for (const byte of bytes) content += String.fromCharCode(byte);
  return { name: file.name, base64: btoa(content) };
}

function downloadAttachment(file: CompanyProfileAttachment) {
  const bytes = Uint8Array.from(atob(file.base64), character => character.charCodeAt(0));
  downloadBlob(file.name, new Blob([bytes], { type: companyAttachmentTypes[companyFileExtension(file.name)] }));
}

export function CompanyProfileFiles({ profile, onLogoChange, onAboutCompanyChange, onPreparingChange }: {
  profile: Pick<CompanyProfile, 'logo' | 'aboutCompany'>;
  onLogoChange: (logo?: string) => void;
  onAboutCompanyChange: (file?: CompanyProfileAttachment) => void;
  onPreparingChange: (preparing: boolean) => void;
}) {
  const [pending, setPending] = useState<'logo' | 'aboutCompany' | null>(null);
  const [error, setError] = useState('');
  const id = useId();
  const request = useRef(0);

  useEffect(() => () => { request.current += 1; }, []);

  async function chooseFile(event: ChangeEvent<HTMLInputElement>, field: 'logo' | 'aboutCompany') {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    const upload = ++request.current;
    setPending(field);
    setError('');
    onPreparingChange(true);
    try {
      if (field === 'logo') {
        const logo = await prepareLogo(file);
        if (upload === request.current) onLogoChange(logo);
      } else {
        const document = await prepareAttachment(file);
        if (upload === request.current) onAboutCompanyChange(document);
      }
    } catch (cause) {
      const message = cause instanceof Error && !(cause instanceof DOMException) ? cause.message : '';
      if (upload === request.current) setError(message || (field === 'logo' ? 'This image could not be opened. Choose another logo.' : 'This document could not be opened. Choose another file.'));
    } finally {
      if (upload === request.current) {
        setPending(null);
        onPreparingChange(false);
      }
    }
  }

  const { logo, aboutCompany } = profile;
  return <div className="grid min-w-0 gap-4 border-t border-line pt-4">
    <div className="flex flex-col items-start gap-3 sm:flex-row">
      <div className="grid h-20 w-32 shrink-0 place-items-center rounded-lg border border-line bg-background p-2 text-brand">
        {logo ? <img src={logo} alt="Company logo" className="h-full w-full object-contain" /> : <ImagePlus size={22} aria-hidden="true" />}
      </div>
      <div className="w-full min-w-0 space-y-2">
        <label className="field">Company Logo
          <Input className={fileInputClass} type="file" aria-describedby={`${id}-logo-formats`} accept={companyLogoExtensions.join(',')}
            disabled={pending !== null} onChange={event => void chooseFile(event, 'logo')} />
        </label>
        <p id={`${id}-logo-formats`} className="text-xs text-muted">JPG, PNG, GIF, BMP, or WebP up to 20 MB.</p>
        {logo && <Button type="button" size="sm" variant="outline" disabled={pending !== null} onClick={() => { onLogoChange(); setError(''); }}>Remove logo</Button>}
      </div>
    </div>
    <div className="space-y-2">
      <label className="field">About Company
        <Input className={fileInputClass} type="file" aria-describedby={`${id}-document-formats`} accept={attachmentExtensions}
          disabled={pending !== null} onChange={event => void chooseFile(event, 'aboutCompany')} />
      </label>
      <p id={`${id}-document-formats`} className="text-xs text-muted">PDF, DOCX, XLS, or XLSX up to 1 MB.</p>
      {aboutCompany && <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-all text-sm text-muted">{aboutCompany.name}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => downloadAttachment(aboutCompany)}>
          <Download size={16} aria-hidden="true" />Download About Company
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={pending !== null} onClick={() => { onAboutCompanyChange(); setError(''); }}>Remove About Company</Button>
      </div>}
    </div>
    {pending && <p role="status" className="text-sm text-muted">{pending === 'logo' ? 'Preparing logo…' : 'Preparing document…'}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
  </div>;
}
