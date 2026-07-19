jest.mock('../config/database', () => ({ connect: jest.fn() }));
const pool = require('../config/database');
const userRepository = require('../models/userRepository');

describe('account deletion transaction', () => {
  test('purges every session for the user before deleting the account', async () => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rows: [{ id: 7 }] })
        .mockResolvedValueOnce({ rowCount: 2 })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({}),
      release: jest.fn(),
    };
    pool.connect.mockResolvedValue(client);
    await expect(userRepository.deleteAccount(7)).resolves.toBe(true);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM user_sessions'),
      ['7'],
    );
    expect(client.query).toHaveBeenCalledWith('DELETE FROM users WHERE id = $1', [7]);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });
});
