import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import type { Employee } from '../data';
import { isUnchangedEmployeeProfileChange } from '../employeeProfileChanges';
import {
  EmployeeProfileDraftStoreProvider, useStore, type EmployeeProfileDraftStep, type EmployeeProfileDraftPreview,
} from '../store';
import type { EmployeeProfileTab } from './EmployeeProfileTabs';

type ProfileForm = { tab: EmployeeProfileTab; collect: () => string | null };
type ProfileDraft = {
  revision: number;
  error: string;
  registerForm: (tab: ProfileForm['tab'], collect: ProfileForm['collect']) => () => void;
  saveChanges: () => EmployeeProfileTab | undefined;
  cancelChanges: () => void;
};

const DraftContext = createContext<ProfileDraft | null>(null);
const unavailable = 'This record is outside the employee profile.';

export function useEmployeeProfileDraft() {
  return useContext(DraftContext);
}

export function EmployeeProfileDraft({ employee, children }: { employee: Employee; children: (employee: Employee) => ReactNode }) {
  const store = useStore();
  const employeeId = employee.id;
  const forms = useRef(new Set<ProfileForm>());
  const steps = useRef<EmployeeProfileDraftStep[]>([]);
  const collecting = useRef<EmployeeProfileDraftStep[] | null>(null);
  const [projection, setProjection] = useState<EmployeeProfileDraftPreview>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');

  const registerForm = useCallback<ProfileDraft['registerForm']>((tab, collect) => {
    const form = { tab, collect };
    forms.current.add(form);
    return () => { forms.current.delete(form); };
  }, []);

  function stage(action: EmployeeProfileDraftStep['action']) {
    const candidate = [...(collecting.current ?? steps.current)];
    const existingRequest = action[0] === 'requestEmployeeProfileChange' ? candidate.findIndex(({ action: item }) =>
      item[0] === 'requestEmployeeProfileChange' && item[1].kind === action[1].kind) : -1;
    if (existingRequest < 0) candidate.push({ id: crypto.randomUUID(), action });
    else if (action[0] === 'requestEmployeeProfileChange' && isUnchangedEmployeeProfileChange(employee, action[1])) {
      candidate.splice(existingRequest, 1);
    } else candidate[existingRequest] = { ...candidate[existingRequest], action };

    const result = store.previewEmployeeProfileDraft(employeeId, candidate);
    if (typeof result === 'string') return result;
    if (collecting.current) collecting.current = candidate;
    else {
      steps.current = candidate;
      setProjection(result);
      setError('');
    }
    return null;
  }

  function cancelChanges() {
    steps.current = [];
    setProjection(undefined);
    setError('');
    setRevision(current => current + 1);
  }

  function saveChanges() {
    collecting.current = steps.current;
    try {
      for (const { tab, collect } of forms.current) {
        const message = collect();
        if (message) {
          setError(message);
          return tab;
        }
      }
      if (!collecting.current.length) return;
      const result = store.saveEmployeeProfileDraft(employeeId, collecting.current);
      if (result) {
        setError(result);
        return;
      }
      const sentForReview = collecting.current.some(step => step.action[0] === 'requestEmployeeProfileChange');
      const updatedProfile = collecting.current.some(step => step.action[0] !== 'requestEmployeeProfileChange');
      cancelChanges();
      store.toast(sentForReview ? updatedProfile ? 'Profile saved and requests sent to HR.' : 'Profile changes submitted to HR.' : 'Profile changes saved.');
    } finally {
      collecting.current = null;
    }
  }

  return <DraftContext.Provider value={{ registerForm, revision, error, saveChanges, cancelChanges }}>
    <EmployeeProfileDraftStoreProvider value={{
      employees: projection ? store.employees.map(person => person.id === employeeId ? projection.employee : person) : store.employees,
      staffOperations: projection ? [...projection.workExperience, ...store.staffOperations.filter(record =>
        record.register !== 'work-experience' || record.employeeId !== employeeId)] : store.staffOperations,
      payrollInsuranceDeductions: projection ? [...projection.insuranceDeductions, ...store.payrollInsuranceDeductions.filter(record =>
        record.employeeId !== employeeId)] : store.payrollInsuranceDeductions,
      updateEmployeeProfile: (id, changes) => id === employeeId ? stage(['updateEmployeeProfile', changes]) : unavailable,
      requestEmployeeProfileChange: (id, change) => id === employeeId ? stage(['requestEmployeeProfileChange', change]) : unavailable,
      saveStaffOperation: (register, id, values, recordId) => register === 'work-experience' && id === employeeId
        ? stage(['saveStaffOperation', values, recordId]) : unavailable,
      removeStaffOperation: (register, recordId) => register === 'work-experience' ? stage(['removeStaffOperation', recordId]) : unavailable,
      saveEmployeePayrollAssignment: (id, kind, assignment, previousTypeId) => id === employeeId
        ? stage(['saveEmployeePayrollAssignment', kind, assignment, previousTypeId]) : unavailable,
      removeEmployeePayrollAssignment: (id, kind, typeId) => id === employeeId ? stage(['removeEmployeePayrollAssignment', kind, typeId]) : unavailable,
      savePayrollInsuranceDeduction: (entry, recordId) => entry.employeeId === employeeId
        ? stage(['savePayrollInsuranceDeduction', entry, recordId]) : unavailable,
      removePayrollInsuranceDeduction: recordId => stage(['removePayrollInsuranceDeduction', recordId]),
      toast: () => {},
    }}>
      {children(projection?.employee ?? employee)}
    </EmployeeProfileDraftStoreProvider>
  </DraftContext.Provider>;
}
