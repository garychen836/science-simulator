import { windPower, type WindRun } from './turbine';

export const INVESTIGATION_VARIABLES = {
  wind: 'wind speed', blade: 'blade length', pitch: 'blade pitch', yaw: 'angle to the wind',
} as const;
export type InvestigationVariable = keyof typeof INVESTIGATION_VARIABLES;
export type InvestigationOutcome = 'rpm' | 'power';
export type InvestigationPrediction = 'faster' | 'the same' | 'slower';

/** Compare a pair only when the chosen model input is the sole changed input. */
export function compareInvestigation(a: WindRun, b: WindRun, variable: InvestigationVariable, outcome: InvestigationOutcome, prediction: InvestigationPrediction) {
  const changed = (Object.keys(INVESTIGATION_VARIABLES) as InvestigationVariable[]).filter(key => (a[key] ?? 0) !== (b[key] ?? 0));
  if (changed.length !== 1 || changed[0] !== variable) return {
    fair: false, text: changed.length === 0
      ? 'Both tests used the same settings. Change your chosen variable and test again.'
      : 'Change only your chosen variable and keep the other modeled settings the same before judging your prediction.',
  };
  const measure = (run: WindRun) => outcome === 'rpm' ? run.rpm : windPower(run.wind, run.blade ?? 0, run).electrical;
  const first = measure(a), second = measure(b);
  const delta = second - first;
  const direction = Math.abs(delta) < 1e-9 ? 'the same' : delta > 0 ? 'faster' : 'slower';
  const verb = direction === 'the same' ? 'stayed the same' : direction === 'faster' ? 'increased' : 'decreased';
  const label = outcome === 'rpm' ? 'Rotor speed' : 'Electrical power';
  const unit = outcome === 'rpm' ? 'turns/min' : 'W';
  return { fair: true, text: `Only ${INVESTIGATION_VARIABLES[variable]} changed. ${label} ${verb} (${first.toFixed(1)} → ${second.toFixed(1)} ${unit}). ${direction === prediction ? 'That matches your prediction.' : 'That differs from your prediction.'}` };
}
