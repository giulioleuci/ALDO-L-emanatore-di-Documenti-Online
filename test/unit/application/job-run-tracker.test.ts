import { JobRunTracker } from '../../../src/application/services/JobRunTracker';

describe('JobRunTracker', () => {
  afterEach(() => jest.useRealTimers());

  test('first run: runCount 1, ESECUZIONE 0, no cut-off window', () => {
    const run = new JobRunTracker();
    run.begin(null, 'a@x.it');
    expect(run.runCount).toBe(1);
    expect(run.window()).toMatchObject({ esecuzione: 0, eseguitoDa: 'a@x.it' });
    expect(run.cutOffWindow({})).toBeNull();
  });

  test('resume continues the accounting from the checkpoint', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:10.000Z'));
    const run = new JobRunTracker();
    const prev = {
      runCount: 1,
      totalDurationMs: 4000,
      eseguitoDa: 'a@x.it',
      esecuzioneIniziata: '2026-01-01T00:00:00.000Z'
    };
    run.begin(prev, undefined);
    jest.advanceTimersByTime(1000);
    expect(run.runCount).toBe(2);
    expect(run.checkpoint()).toMatchObject({
      runCount: 2,
      totalDurationMs: 5000,
      eseguitoDa: 'a@x.it'
    });
    expect(run.window().esecuzione).toBe(1);
    expect(run.cutOffWindow(prev)).toMatchObject({
      esecuzione: 0,
      inizio: prev.esecuzioneIniziata,
      durataSec: 11,
      eseguitoDa: 'a@x.it'
    });
  });
});
