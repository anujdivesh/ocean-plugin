import { saveRiskThresholdOverride } from '../riskDataService';

describe('saveRiskThresholdOverride', () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn();
  });

  it('sends the stored plugin login token with the save', async () => {
    localStorage.setItem('auth_token', 'abc123');
    global.fetch.mockResolvedValue({ ok: true, status: 200 });
    await saveRiskThresholdOverride(7, 1.7, 1.83);
    const [, options] = global.fetch.mock.calls[0];
    expect(options.method).toBe('PUT');
    expect(options.headers.Authorization).toBe('Bearer abc123');
    expect(JSON.parse(options.body)).toEqual({ minor: 1.7, moderate: 1.83 });
  });

  it('sends no Authorization header without a stored token', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 200 });
    await saveRiskThresholdOverride(7, 1.7, 1.83);
    expect(global.fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('exposes the HTTP status when the server refuses the save', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 401, statusText: 'Unauthorized' });
    await expect(saveRiskThresholdOverride(7, 1.7, 1.83)).rejects.toMatchObject({ status: 401 });
  });
});
