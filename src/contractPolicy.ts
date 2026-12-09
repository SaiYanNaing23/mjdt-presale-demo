import { isCalendarDate, type ContractAlert } from './data';

export function contractAlertDate(expiry: string) {
  if (!isCalendarDate(expiry)) return '';
  const alert = new Date(`${expiry}T00:00:00Z`);
  alert.setUTCDate(alert.getUTCDate() - 7);
  return alert.toISOString().slice(0, 10);
}

export function isContractReviewDue(contract: Pick<ContractAlert, 'expires' | 'status'>, on: string) {
  const alert = contractAlertDate(contract.expires);
  return contract.status === 'Due for review' && Boolean(alert) && alert <= on;
}
