import { auditEvent } from '../../sdk/audit-trace';
import { bankStockFinishRule } from '../dashboard-supply-finish';

export function reportBankStockTarget(banked: number, target: number, details: object = {}) {
    // Existing supervisors recognize this milestone for all bank-stock activities.
    auditEvent('milestone', bankStockFinishRule.milestone, { ...details, banked, target });
}
