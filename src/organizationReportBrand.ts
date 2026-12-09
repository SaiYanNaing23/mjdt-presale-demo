import type { CompanyProfile } from './companyProfile';
import type { OrganizationCompany } from './organizationGroups';

export function organizationReportBrand(company: OrganizationCompany | undefined,
  workspace: { company: string; companyProfile: CompanyProfile }) {
  return {
    companyName: company?.description ?? workspace.company,
    logo: (company?.profile ?? workspace.companyProfile).logo,
  };
}
