jest.mock('../services/settingsService');
const settingsService = require('../services/settingsService');
const controller = require('../controllers/settingsController');

describe('settingsController account deletion', () => {
  test('destroys the authenticated session after deletion', async () => {
    settingsService.deleteAccount.mockResolvedValue(true);
    const request = {
      user: { id: 7 },
      body: { currentPassword: 'CurrentPassword1', confirmationPhrase: 'DELETE MY ACCOUNT' },
      session: { destroy: jest.fn((callback) => callback()) },
    };
    const response = {
      clearCookie: jest.fn(),
      redirect: jest.fn(),
    };
    await controller.deleteAccount(request, response, jest.fn());
    expect(settingsService.deleteAccount).toHaveBeenCalledWith(
      7,
      'CurrentPassword1',
      'DELETE MY ACCOUNT',
    );
    expect(request.session.destroy).toHaveBeenCalled();
    expect(response.clearCookie).toHaveBeenCalledWith('griv.sid');
    expect(response.redirect).toHaveBeenCalledWith('/?accountDeleted=1');
  });
});
