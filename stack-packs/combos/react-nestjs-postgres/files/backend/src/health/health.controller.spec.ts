import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('trả { status: "ok" }', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' });
  });
});
