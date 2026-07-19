jest.mock('../config/database', () => ({ connect: jest.fn(), query: jest.fn(), end: jest.fn() }));
const { assertDemoEnvironment, demoPlan, DEMO_EMAIL } = require('../database/demoSeed');

describe('development-only demo data', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  test('refuses production and test environments', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgres://example.invalid/griv';
    expect(assertDemoEnvironment).toThrow('NODE_ENV=development');
    process.env.NODE_ENV = 'test';
    expect(assertDemoEnvironment).toThrow('NODE_ENV=development');
  });

  test('refuses a database explicitly identified as production', () => {
    process.env.NODE_ENV = 'development';
    process.env.DATABASE_URL = 'postgres://example.invalid/griv';
    process.env.PRODUCTION_DATABASE_URL = process.env.DATABASE_URL;
    expect(assertDemoEnvironment).toThrow('PRODUCTION_DATABASE_URL');
  });

  test('builds realistic history while leaving today available for check-in', () => {
    const plan = demoPlan(new Date('2026-07-18T18:00:00Z'));
    expect(plan.activeWeekdays.has(6)).toBe(true);
    expect(plan.sessions).toHaveLength(6);
    expect(plan.sessions.map((session) => session.status)).toEqual([
      'completed',
      'completed',
      'missed',
      'completed',
      'abandoned',
      'completed',
    ]);
    expect(plan.sessions.every((session) => session.date < plan.today)).toBe(true);
    expect(DEMO_EMAIL.endsWith('.local')).toBe(true);
  });
});
