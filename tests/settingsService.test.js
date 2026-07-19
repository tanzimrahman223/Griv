jest.mock('../models/userRepository');
const bcrypt = require('bcrypt');
const userRepository = require('../models/userRepository');
const settingsService = require('../services/settingsService');

describe('settingsService', () => {
  let passwordHash;
  beforeAll(async () => {
    passwordHash = await bcrypt.hash('CurrentPassword1', 4);
  });
  beforeEach(() => {
    jest.clearAllMocks();
    userRepository.findUserWithPasswordById.mockResolvedValue({
      id: 7,
      password_hash: passwordHash,
    });
  });

  test('updates validated profile fields through the repository', async () => {
    userRepository.updateProfile.mockResolvedValue({ id: 7, first_name: 'Ada' });
    await settingsService.updateProfile(7, {
      firstName: 'Ada',
      lastName: 'Lovelace',
      timezone: 'Europe/London',
    });
    expect(userRepository.updateProfile).toHaveBeenCalledWith(7, {
      firstName: 'Ada',
      lastName: 'Lovelace',
      timezone: 'Europe/London',
    });
  });

  test('changes the password only after current-password verification', async () => {
    userRepository.updatePassword.mockResolvedValue(true);
    await settingsService.changePassword(7, 'CurrentPassword1', 'DifferentPassword2');
    const newHash = userRepository.updatePassword.mock.calls[0][1];
    expect(await bcrypt.compare('DifferentPassword2', newHash)).toBe(true);
  });

  test('rejects an incorrect current password', async () => {
    await expect(
      settingsService.changePassword(7, 'WrongPassword1', 'DifferentPassword2'),
    ).rejects.toMatchObject({ code: 'INVALID_CURRENT_PASSWORD', status: 401 });
    expect(userRepository.updatePassword).not.toHaveBeenCalled();
  });

  test('updates completion and missed-email preferences independently', async () => {
    userRepository.updateNotificationPreferences.mockResolvedValue({
      completion_emails_enabled: false,
      missed_emails_enabled: true,
    });
    await settingsService.updateNotificationPreferences(7, {
      completionEmails: false,
      missedEmails: true,
    });
    expect(userRepository.updateNotificationPreferences).toHaveBeenCalledWith(7, false, true);
  });

  test('requires the explicit deletion phrase before checking the password', async () => {
    await expect(
      settingsService.deleteAccount(7, 'CurrentPassword1', 'delete'),
    ).rejects.toMatchObject({ code: 'INVALID_CONFIRMATION' });
    expect(userRepository.deleteAccount).not.toHaveBeenCalled();
  });

  test('deletes the account after password confirmation', async () => {
    userRepository.deleteAccount.mockResolvedValue(true);
    await settingsService.deleteAccount(7, 'CurrentPassword1', 'DELETE MY ACCOUNT');
    expect(userRepository.deleteAccount).toHaveBeenCalledWith(7);
  });
});
