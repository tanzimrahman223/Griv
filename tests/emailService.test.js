jest.mock('../models/accountabilityRepository');
const repository = require('../models/accountabilityRepository');
const emailService = require('../services/emailService');

describe('emailService', () => {
  const message = { subject: 'Subject', text: 'Plain text', html: '<p>Message</p>' };
  const originalKey = process.env.BREVO_API_KEY;
  const originalFrom = process.env.EMAIL_FROM;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.BREVO_API_KEY;
    process.env.NODE_ENV = 'test';
    repository.createNotificationLog.mockResolvedValue(91);
    repository.finishNotificationLog.mockResolvedValue();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => console.warn.mockRestore());
  afterAll(() => {
    process.env.BREVO_API_KEY = originalKey;
    process.env.EMAIL_FROM = originalFrom;
  });

  test('logs every development email attempt and marks it sent', async () => {
    await emailService.deliver({
      userId: 7,
      to: 'partner@example.com',
      type: 'partner_invitation',
      template: message,
    });
    expect(repository.createNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: 'partner@example.com' }),
    );
    expect(repository.finishNotificationLog).toHaveBeenCalledWith(91, {
      status: 'sent',
      providerMessageId: null,
    });
    expect(console.warn).toHaveBeenCalledWith(
      '[Griv development email]',
      expect.objectContaining({ to: 'partner@example.com' }),
    );
  });

  test('records a failed attempt when production email is not configured', async () => {
    process.env.NODE_ENV = 'production';
    await expect(
      emailService.deliver({
        userId: 7,
        to: 'partner@example.com',
        type: 'partner_invitation',
        template: message,
      }),
    ).rejects.toThrow('not configured');
    expect(repository.finishNotificationLog).toHaveBeenCalledWith(
      91,
      expect.objectContaining({ status: 'failed', failureType: 'permanent' }),
    );
  });

  test('does not redeliver when the notification log reports a duplicate', async () => {
    repository.createNotificationLog.mockResolvedValue(null);
    await expect(
      emailService.deliver({
        userId: 7,
        workoutSessionId: 4,
        to: 'partner@example.com',
        type: 'workout_missed',
        template: message,
      }),
    ).resolves.toEqual({ duplicate: true });
    expect(repository.finishNotificationLog).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  test('classifies provider and network failures for safe retry behavior', () => {
    expect(emailService.classifyFailure({ statusCode: 503 })).toBe('temporary');
    expect(emailService.classifyFailure({ code: 'ETIMEDOUT' })).toBe('temporary');
    expect(emailService.classifyFailure({ statusCode: 400 })).toBe('permanent');
  });

  test('delivers through Brevo and records the provider message id', async () => {
    process.env.BREVO_API_KEY = 'test-key';
    process.env.EMAIL_FROM = 'Griv <owner@example.com>';
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      json: jest.fn().mockResolvedValue({ messageId: '<brevo-message-id>' }),
    });

    await expect(
      emailService.deliver({
        userId: 7,
        to: 'partner@example.com',
        type: 'partner_invitation',
        template: message,
      }),
    ).resolves.toEqual({ logId: 91, providerMessageId: '<brevo-message-id>' });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(repository.finishNotificationLog).toHaveBeenCalledWith(91, {
      status: 'sent',
      providerMessageId: '<brevo-message-id>',
    });
    fetchSpy.mockRestore();
  });
});
