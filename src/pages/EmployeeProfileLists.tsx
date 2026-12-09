import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import {
  employeeAssets, employeeEducationRecords, formatDate,
  type Employee, type EmployeeAsset, type EmployeeEducationRecord, type EmployeeFamilyMember,
} from '../data';
import { useStore } from '../store';
import { type EmployeeProfileChangeDraft } from '../employeeProfileChanges';
import { employeeCatalogChoices } from './EmployeeCatalogField';
import { ProfileChangeStatus } from './EmployeeProfileChanges';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { ProfileActions, ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type ProfileRecord = Record<string, string | undefined> & { id: string };
type RecordSummary = { title: string; details: string[] };
type RecordAction = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };
type RecordPatch = Partial<Pick<Employee, 'educationRecords' | 'familyMembers' | 'assets'>>;
const recordDate = { day: 'numeric', month: 'short', year: 'numeric' } as const;

type ProfileRecordSectionProps = {
  employee: Employee;
  actionHost: HTMLElement | null;
};

type RecordListProps<T extends ProfileRecord> = ProfileRecordSectionProps & {
  request?: { kind: 'family' | 'education'; draft: (records: T[]) => EmployeeProfileChangeDraft };
  recordLabel: string;
  listLabel: string;
  emptyLabel: string;
  fields: readonly ProfileFormField[];
  getRecords: (employee: Employee) => readonly T[];
  getPatch: (records: T[]) => RecordPatch;
  makeRecord: (id: string, values: Record<string, string>) => T;
  summarize: (record: T) => RecordSummary;
};

function ProfileRecordList<T extends ProfileRecord>({
  employee, actionHost, request, recordLabel, listLabel, emptyLabel, fields, getRecords, getPatch, makeRecord, summarize,
}: RecordListProps<T>) {
  const { updateEmployeeProfile, requestEmployeeProfileChange, employeeProfileChanges, toast, canManageUsers } = useStore();
  const inDraft = Boolean(useEmployeeProfileDraft());
  const pendingChange = request && employeeProfileChanges.find(record => record.employeeId === employee.id && record.change.kind === request.kind);
  const mayEdit = request ? pendingChange?.status !== 'Pending' : canManageUsers;
  const [action, setAction] = useState<RecordAction | null>(null);
  const records = getRecords(employee);
  const paging = usePagination(records, employee.id);
  const selected = action && 'id' in action ? records.find(record => record.id === action.id) : undefined;
  const selectedTitle = selected ? summarize(selected).title : '';
  const adding = action?.kind === 'add';
  const recordName = recordLabel[0].toUpperCase() + recordLabel.slice(1);

  function persist(recordsFor: (records: readonly T[]) => T[]) {
    return request ? requestEmployeeProfileChange(employee.id, request.draft(recordsFor(records)))
      : updateEmployeeProfile(employee.id, current => getPatch(recordsFor(getRecords(current))));
  }

  function save(values: Record<string, string>) {
    const record = makeRecord(selected?.id ?? crypto.randomUUID(), values);
    const error = persist(previous => adding ? [record, ...previous] : previous.map(item => item.id === record.id ? record : item));
    if (!error) {
      if (adding) paging.setPage(1);
      toast(request ? 'Profile change submitted to HR.' : `${recordName} saved.`);
    }
    return error;
  }

  function remove() {
    if (!selected) return 'This record is unavailable.';
    const error = persist(previous => previous.filter(record => record.id !== selected.id));
    if (!error) toast(request ? 'Profile change submitted to HR.' : `${recordName} removed.`);
    return error;
  }

  function onOpenChange(open: boolean) {
    if (!open) setAction(null);
  }

  return <>
    <ProfileActions host={actionHost}>
      <Button type="button" size="sm" disabled={!mayEdit} className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'add' })}>
        <Plus aria-hidden="true" /> Add {recordLabel}
      </Button>
    </ProfileActions>
    <ProfileChangeStatus request={pendingChange} />
    {records.length ? <div className="rounded-lg border border-line">
      <ul aria-label={listLabel} className="divide-y divide-line">
        {paging.items.map(record => {
          const { title, details } = summarize(record);
          return <li key={record.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-sm font-bold text-ink">{title}</p>
              {details.length > 0 && <p className="mt-1 break-words text-sm text-ink/70">{details.join(' · ')}</p>}
            </div>
            {mayEdit && <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
                aria-label={`Edit ${recordLabel}: ${title}`} onClick={() => setAction({ kind: 'edit', id: record.id })}>Edit</Button>
              <Button type="button" variant="ghost" size="sm" className="text-red-700 hover:bg-red-50 focus-visible:ring-sidebar-ring"
                aria-label={`Remove ${recordLabel}: ${title}`} onClick={() => setAction({ kind: 'remove', id: record.id })}>Remove</Button>
            </div>}
          </li>;
        })}
      </ul>
      {paging.total > paging.pageSize && <Pagination {...paging} />}
    </div> : <p className="rounded-lg border border-dashed border-line bg-background p-5 text-sm text-ink/70">{emptyLabel}</p>}
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={onOpenChange}
      title={`${adding ? 'Add' : 'Edit'} ${recordLabel}`} description={employee.name}
      fields={fields} values={selected ?? {}}
      saveLabel={inDraft ? adding ? 'Add to draft' : 'Apply to draft' : request ? 'Submit to HR' : `Save ${recordLabel}`} onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={onOpenChange}
      title={`Remove ${recordLabel}`}
      description={inDraft ? `Remove ${selectedTitle} when you save the profile.`
        : request ? `Ask HR to remove ${selectedTitle} from your profile.` : `Remove ${selectedTitle} from ${employee.name}’s profile.`}
      removeLabel={inDraft ? 'Remove from draft' : request ? 'Submit to HR' : `Remove ${recordLabel}`} onRemove={remove} />
  </>;
}

export function EmployeeEducationRecords({ employee, actionHost }: ProfileRecordSectionProps) {
  const { employeeCodeRecords, currentUser, isWorkspaceAdmin } = useStore();
  const ownProfile = !isWorkspaceAdmin && currentUser?.employeeId === employee.id;
  const fields: ProfileFormField[] = [
    { name: 'institution', label: 'School or university', required: true, maxLength: 150 },
    { name: 'location', label: 'Location or division', maxLength: 150 },
    { name: 'degree', label: 'Degree level', maxLength: 120, catalogText: true, options: employeeCatalogChoices(employeeCodeRecords.education, 'name') },
    { name: 'fieldOfStudy', label: 'Area of study', maxLength: 120, catalogText: true, options: employeeCatalogChoices(employeeCodeRecords.subject, 'name') },
    { name: 'country', label: 'Country', maxLength: 120, catalogText: true, options: employeeCatalogChoices(employeeCodeRecords.country, 'name') },
    { name: 'qualification', label: 'Qualification', maxLength: 120, catalogText: true,
      options: employeeCatalogChoices(employeeCodeRecords['other-qualification'], 'name') },
    { name: 'fromDate', label: 'From date', type: 'date' },
    { name: 'toDate', label: 'To date', type: 'date' },
    { name: 'graduationYear', label: 'Graduation year', maxLength: 4, inputMode: 'numeric', pattern: '[1-9][0-9]{3}', placeholder: 'YYYY' },
  ];
  return <ProfileRecordList<EmployeeEducationRecord> employee={employee} actionHost={actionHost} recordLabel="education" listLabel="Education records"
    request={ownProfile ? { kind: 'education', draft: values => ({ kind: 'education', values }) } : undefined}
    emptyLabel="No education records" fields={fields} getRecords={employeeEducationRecords}
    getPatch={educationRecords => ({ educationRecords })}
    makeRecord={(id, { institution, qualification, degree, fieldOfStudy, graduationYear, location, country, fromDate, toDate }) =>
      ({ id, institution, qualification, degree, fieldOfStudy, graduationYear, location, country, fromDate, toDate })}
    summarize={record => ({ title: record.qualification || record.degree || record.institution, details: [
      record.institution, record.degree ?? '', record.fieldOfStudy, record.location ?? '', record.country ?? '',
      record.fromDate ? `From ${formatDate(record.fromDate, recordDate)}` : '',
      record.toDate ? `To ${formatDate(record.toDate, recordDate)}` : '', record.graduationYear,
    ].filter(Boolean) })} />;
}

export function EmployeeFamilyRecords({ employee, actionHost }: ProfileRecordSectionProps) {
  const { employeeCodeRecords, isWorkspaceAdmin, currentUser } = useStore();
  const fields: ProfileFormField[] = [
    { name: 'name', label: 'Full name', required: true, maxLength: 100 },
    { name: 'relationship', label: 'Relationship', required: true, maxLength: 80 },
    { name: 'dateOfBirth', label: 'Date of birth', type: 'date' },
    { name: 'occupationId', label: 'Occupation', options: employeeCatalogChoices(employeeCodeRecords.occupation), searchable: true },
  ];
  return <ProfileRecordList<EmployeeFamilyMember> employee={employee} actionHost={actionHost} recordLabel="family member" listLabel="Family members"
    request={!isWorkspaceAdmin && currentUser?.employeeId === employee.id ? { kind: 'family', draft: values => ({ kind: 'family', values }) } : undefined}
    emptyLabel="No family information recorded" fields={fields} getRecords={current => current.familyMembers ?? []}
    getPatch={familyMembers => ({ familyMembers })}
    makeRecord={(id, { name, relationship, dateOfBirth, occupationId }) => ({ id, name, relationship, dateOfBirth, occupationId: occupationId || undefined })}
    summarize={({ name, relationship, dateOfBirth, occupationId }) => ({
      title: name, details: [relationship, dateOfBirth && `Born ${formatDate(dateOfBirth, recordDate)}`,
        employeeCodeRecords.occupation.find(item => item.id === occupationId)?.name ?? ''].filter(Boolean),
    })} />;
}

export function assetFields(propertyTypes: readonly { id: string; name: string; code: string }[]): ProfileFormField[] {
  return [
    { name: 'asset', label: 'Asset', required: true, maxLength: 100 },
    { name: 'assetTag', label: 'Asset tag', required: true, maxLength: 80 },
    { name: 'issued', label: 'Issued date', type: 'date' },
    { name: 'returned', label: 'Returned date', type: 'date' },
    { name: 'propertyTypeId', label: 'Property type', searchable: true, options: employeeCatalogChoices(propertyTypes) },
  ];
}

export function EmployeeAssetRecords({ employee, actionHost }: ProfileRecordSectionProps) {
  const { employeeCodeRecords } = useStore();
  const propertyTypes = employeeCodeRecords['property-type'];
  return <ProfileRecordList<EmployeeAsset> employee={employee} actionHost={actionHost} recordLabel="asset" listLabel="Assigned assets"
    emptyLabel="No assets assigned" fields={assetFields(propertyTypes)} getRecords={employeeAssets}
    getPatch={assets => ({ assets })}
    makeRecord={(id, { asset, assetTag, issued, returned, propertyTypeId }) => ({ id, asset, assetTag, issued, returned: returned || undefined, propertyTypeId: propertyTypeId || undefined })}
    summarize={({ asset, assetTag, issued, returned, propertyTypeId }) => ({ title: asset, details: [
      assetTag, propertyTypes.find(type => type.id === propertyTypeId)?.name ?? '', issued && `Issued ${formatDate(issued, recordDate)}`,
      returned ? `Returned ${formatDate(returned, recordDate)}` : 'Active',
    ].filter(Boolean) })} />;
}
