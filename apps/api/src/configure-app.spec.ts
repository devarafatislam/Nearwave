import { corsOptions } from './configure-app.js';

describe('corsOptions', () => {
  it('lets any browser origin call a development or test API (expo start --web)', () => {
    expect(corsOptions({ NODE_ENV: 'development', CORS_ORIGINS: undefined }).origin).toBe(true);
    expect(corsOptions({ NODE_ENV: 'test', CORS_ORIGINS: undefined }).origin).toBe(true);
  });

  it('allows only the listed origins in production', () => {
    const options = corsOptions({ NODE_ENV: 'production', CORS_ORIGINS: ' https://app.nearwave.app/ ,https://beta.nearwave.app' });
    expect(options.origin).toEqual(['https://app.nearwave.app', 'https://beta.nearwave.app']);
  });

  it('allows no browser origin in production unless one is listed', () => {
    expect(corsOptions({ NODE_ENV: 'production', CORS_ORIGINS: undefined }).origin).toBe(false);
  });
});
