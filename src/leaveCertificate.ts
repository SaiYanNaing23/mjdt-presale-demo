import { downloadBlob } from './lib/utils';

export type LeaveCertificate = { name: string; base64: string };
const maxCertificateBytes = 1024 * 1024;

export function restoreLeaveCertificate(value: unknown): LeaveCertificate | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { name, base64 } = value as Partial<LeaveCertificate>;
  if (typeof name !== 'string' || !name.trim() || name.length > 255 || /[\\/\x00-\x1f\x7f]/.test(name)
    || typeof base64 !== 'string' || base64.length > Math.ceil(maxCertificateBytes / 3) * 4
    || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return undefined;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return base64.length / 4 * 3 - padding <= maxCertificateBytes ? { name, base64 } : undefined;
}

export async function readLeaveCertificate(file: File) {
  if (!file.size || file.size > maxCertificateBytes) throw new Error('Choose a nonempty certificate file up to 1 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let content = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    content += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  const certificate = restoreLeaveCertificate({ name: file.name, base64: btoa(content) });
  if (!certificate) throw new Error('Choose a certificate with a valid filename.');
  return certificate;
}

export function downloadLeaveCertificate(value: LeaveCertificate) {
  const certificate = restoreLeaveCertificate(value);
  if (!certificate) return;
  const contents = Uint8Array.from(atob(certificate.base64), byte => byte.charCodeAt(0));
  downloadBlob(certificate.name, new Blob([contents], { type: 'application/octet-stream' }));
}
