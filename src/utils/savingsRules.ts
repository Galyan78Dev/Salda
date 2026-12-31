import type { SavingsGoal } from '../types/finance';
import { roundCurrency } from './debtEngine';

export type SavingsRuleTrigger = 'on_income' | 'on_debt_settled';

export interface SavingsRule {
  id: string;
  enabled: boolean;
  trigger: SavingsRuleTrigger;
  goalId: string;
  mode: 'percent' | 'fixed';
  value: number; // e.g. 10 (%) or 25 (USD)
  label: string;
}

export interface SavingsRuleSuggestion {
  ruleId: string;
  goalId: string;
  goalTitle: string;
  amount: number;
  currency: 'USD' | 'VES';
  reason: string;
}

export function evaluateSavingsRule(params: {
  rule: SavingsRule;
  goals: SavingsGoal[];
  baseAmount: number;
  baseCurrency: 'USD' | 'VES';
  contextLabel: string;
}): SavingsRuleSuggestion | null {
  const { rule, goals, baseAmount, baseCurrency, contextLabel } = params;
  if (!rule.enabled || baseAmount <= 0) return null;
  const goal = goals.find((g) => g.id === rule.goalId && g.status === 'activa');
  if (!goal) return null;

  const rawAmount =
    rule.mode === 'percent' ? (baseAmount * rule.value) / 100 : rule.value;
  const amount =
    baseCurrency === 'VES'
      ? Math.max(0, Math.round(rawAmount))
      : Math.max(0, roundCurrency(rawAmount));
  if (amount <= 0) return null;

  return {
    ruleId: rule.id,
    goalId: goal.id,
    goalTitle: goal.title,
    amount,
    currency: baseCurrency,
    reason:
      rule.trigger === 'on_income'
        ? `Regla: ${rule.mode === 'percent' ? `${rule.value}% de` : 'Apartado fijo por'} ${contextLabel}`
        : `¡Saldaste ${contextLabel}! Redirige la cuota liberada`,
  };
}

export function estimateGoalCompletionMonths(
  goal: Pick<SavingsGoal, 'targetAmount' | 'savedAmount'>,
  monthlyContribution: number
): number | null {
  const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
  if (remaining <= 0) return 0;
  if (monthlyContribution <= 0) return null;
  return Math.ceil(remaining / monthlyContribution);
}

export function loadSavingsRules(scopeKey: string): SavingsRule[] {
  try {
    const raw = localStorage.getItem(`salda_savings_rules_${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavingsRules(scopeKey: string, rules: SavingsRule[]): void {
  try {
    localStorage.setItem(`salda_savings_rules_${scopeKey}`, JSON.stringify(rules));
  } catch {
    // ignore storage quota errors
  }
}
