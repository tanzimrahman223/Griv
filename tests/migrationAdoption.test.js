jest.mock('../config/database', () => ({ connect: jest.fn(), end: jest.fn() }));
jest.mock('../utils/logger');
const logger = require('../utils/logger');
const { adoptInitializedSchema } = require('../database/migrate');

describe('migration ledger adoption', () => {
  test('marks a current schema initialized before the ledger was introduced', async () => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{ has_users: true, has_security: true, has_latest: true }],
        })
        .mockResolvedValue({ rows: [] }),
    };
    const applied = new Set();
    await adoptInitializedSchema(client, applied, ['001.up.sql', '002.up.sql']);
    expect(applied).toEqual(new Set(['001.up.sql', '002.up.sql']));
    expect(logger.warn).toHaveBeenCalledWith('database_migration_ledger_adopted', { versions: 2 });
  });

  test('refuses to replay migration 001 over an older partial schema', async () => {
    const client = {
      query: jest.fn().mockResolvedValue({
        rows: [{ has_users: true, has_security: false, has_latest: false }],
      }),
    };
    await expect(adoptInitializedSchema(client, new Set(), ['001.up.sql'])).rejects.toThrow(
      'Existing schema predates the migration ledger',
    );
  });
});
