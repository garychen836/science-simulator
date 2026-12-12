import { describe, expect, it } from 'vitest';
import { compareInvestigation } from '@/lib/investigation';
import { rotorRpm } from '@/lib/turbine';

const run = (wind: number, blade: number, pitch = 15, yaw = 0) => ({ wind, blade, pitch, yaw, rpm: rotorRpm(wind, blade, {pitch, yaw}) });
describe('fair turbine investigations', () => {
  it('compares a blade-length prediction with the actual model output', () => {
    const result = compareInvestigation(run(6, 20), run(6, 30), 'blade', 'rpm', 'slower');
    expect(result.fair).toBe(true);
    expect(result.text).toContain('matches your prediction');
  });
  it('does not judge a prediction when two inputs change', () => {
    const result = compareInvestigation(run(6, 20), run(8, 30), 'blade', 'power', 'faster');
    expect(result.fair).toBe(false);
    expect(result.text).not.toContain('matches your prediction');
  });
  it('recognises power changing when pitch changes even if rotor speed does not', () => {
    const result = compareInvestigation(run(6, 30, 5), run(6, 30, 15), 'pitch', 'power', 'faster');
    expect(result.fair).toBe(true);
    expect(result.text).toContain('increased');
  });
});
