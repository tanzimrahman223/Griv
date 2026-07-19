jest.mock('../models/userRepository', () => ({
  createUser: jest.fn(),
  findUserByEmail: jest.fn(),
}));

const bcrypt = require('bcrypt');
const userRepository = require('../models/userRepository');
const authService = require('../services/authService');

describe('authentication service', () => {
  test('hashes passwords before persistence', async () => {
    userRepository.createUser.mockImplementation(async (data) => ({ id: 1, ...data }));
    const result = await authService.registerUser({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      password: 'SecureTraining1',
      timezone: 'UTC',
    });

    expect(result.passwordHash).not.toBe('SecureTraining1');
    expect(await bcrypt.compare('SecureTraining1', result.passwordHash)).toBe(true);
  });

  test('returns a safe user when credentials match', async () => {
    const passwordHash = await bcrypt.hash('SecureTraining1', 4);
    userRepository.findUserByEmail.mockResolvedValue({
      id: 1,
      email: 'ada@example.com',
      password_hash: passwordHash,
    });
    const result = await authService.verifyCredentials('ada@example.com', 'SecureTraining1');

    expect(result).toEqual({ id: 1, email: 'ada@example.com' });
    expect(result).not.toHaveProperty('password_hash');
  });
});
