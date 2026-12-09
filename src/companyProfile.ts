export const defaultCompanyName = 'ACE';
export const defaultCompanyLogo = '/ace-app-logo.png';

export const companyProfileLimits = { company: 100, contactAddress: 200, email: 50, phone: 30, fax: 20 };
export const companyLogoExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
export const maxCompanyLogoBytes = 20 * 1024 * 1024;
export const maxCompanyLogoDataLength = 1_000_000;
export const maxCompanyAttachmentBytes = 1024 * 1024;
export const companyAttachmentTypes: Readonly<Record<string, string>> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export type CompanyProfileAttachment = { name: string; base64: string };
export type CompanyProfile = {
  contactAddress: string;
  email: string;
  phone: string;
  fax: string;
  logo?: string;
  aboutCompany?: CompanyProfileAttachment;
};
export type CompanyProfileDraft = CompanyProfile & { company: string };

export function companyFileExtension(name: string) {
  return name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? '';
}

function isBase64(value: string) {
  return value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value) && !/\s/.test(value);
}

function restoreLogo(value: unknown) {
  if (value === defaultCompanyLogo) return value;
  if (typeof value !== 'string' || value.length > maxCompanyLogoDataLength) return undefined;
  const [header, content] = value.split(',');
  return (header === 'data:image/webp;base64' || header === 'data:image/png;base64') && content
    && content.length + header.length + 1 === value.length && isBase64(content) ? value : undefined;
}

function restoreAttachment(value: unknown): CompanyProfileAttachment | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { name, base64 } = value as Record<string, unknown>;
  if (typeof name !== 'string' || name.length > 255 || /[\\/\x00-\x1f\x7f]/.test(name)
    || !Object.hasOwn(companyAttachmentTypes, companyFileExtension(name)) || typeof base64 !== 'string'
    || base64.length > Math.ceil(maxCompanyAttachmentBytes / 3) * 4 || !isBase64(base64)) return undefined;
  const bytes = (base64.length / 4) * 3 - (base64.match(/=+$/)?.[0].length ?? 0);
  return bytes <= maxCompanyAttachmentBytes ? { name, base64 } : undefined;
}

export function restoreCompanyProfile(value: unknown, office: string): CompanyProfile {
  const profile = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    contactAddress: (typeof profile.contactAddress === 'string' ? profile.contactAddress : office).slice(0, companyProfileLimits.contactAddress),
    email: typeof profile.email === 'string' ? profile.email.slice(0, companyProfileLimits.email) : '',
    phone: typeof profile.phone === 'string' ? profile.phone.slice(0, companyProfileLimits.phone) : '',
    fax: typeof profile.fax === 'string' ? profile.fax.slice(0, companyProfileLimits.fax) : '',
    logo: restoreLogo(profile.logo),
    aboutCompany: restoreAttachment(profile.aboutCompany),
  };
}

export function prepareCompanyProfile(draft: CompanyProfileDraft): CompanyProfileDraft | string {
  const company = draft.company.trim();
  const contactAddress = draft.contactAddress.trim();
  const email = draft.email.trim();
  const phone = draft.phone.trim();
  const fax = draft.fax.trim();
  if (!company || company.length > companyProfileLimits.company) return 'Enter a company name up to 100 characters.';
  if (contactAddress.length > companyProfileLimits.contactAddress) return 'Enter a contact address up to 200 characters.';
  if (email && (email.length > companyProfileLimits.email || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email))) {
    return 'Enter a valid email address up to 50 characters.';
  }
  if (phone.length > companyProfileLimits.phone) return 'Enter a phone number up to 30 characters.';
  if (fax.length > companyProfileLimits.fax) return 'Enter a fax number up to 20 characters.';
  const logo = restoreLogo(draft.logo);
  const aboutCompany = restoreAttachment(draft.aboutCompany);
  if (draft.logo && !logo) return 'Choose a valid company logo.';
  if (draft.aboutCompany && !aboutCompany) return 'Choose an About Company document up to 1 MB.';
  return { company, contactAddress, email, phone, fax, logo, aboutCompany };
}
