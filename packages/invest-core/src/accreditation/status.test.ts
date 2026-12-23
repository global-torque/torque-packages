import { describe, expect, it } from 'vitest';
import {
  AccreditationAlerts,
  AccreditationTextStatuses,
  AccreditationTypes,
} from './status.ts';

describe('accreditation status presentation', () => {
  it('presents reasonable belief distinctly from verified accreditation', () => {
    const reasonableBelief = AccreditationTypes.reasonable_belief;
    const approved = AccreditationTypes.approved;

    expect(AccreditationTextStatuses[reasonableBelief].text).toBe('Reasonable Belief');
    expect(AccreditationTextStatuses[reasonableBelief].class).not.toBe(
      AccreditationTextStatuses[approved].class,
    );
    expect(AccreditationTextStatuses[reasonableBelief].tooltip).toMatch(/not verified accreditation/i);
    expect(AccreditationAlerts[reasonableBelief].title).toBe('Reasonable Belief');
    expect(AccreditationAlerts[reasonableBelief].description).toMatch(/not verified accreditation/i);
    expect(AccreditationAlerts[reasonableBelief].title).not.toBe(AccreditationAlerts[approved].title);
  });
});
