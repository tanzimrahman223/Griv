jest.mock('../models/accountabilityRepository');
jest.mock('../services/emailService');
const repository = require('../models/accountabilityRepository');
const emailService = require('../services/emailService');
const service = require('../services/accountabilityService');

const user = { id: 7, first_name: 'Ada', email: 'ada@example.com' };
const invitation = {
  id: 11,
  user_id: 7,
  name: 'Grace',
  email: 'grace@example.com',
  owner_first_name: 'Ada',
  owner_email: 'ada@example.com',
  invitation_status: 'pending',
  invitation_expires_at: '2026-07-25T12:00:00Z',
};

describe('accountabilityService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    emailService.deliver.mockResolvedValue({ logId: 1 });
  });

  test('creates a hashed, expiring invitation and sends it', async () => {
    repository.save.mockImplementation((_id, partner, digest, expiresAt) =>
      Promise.resolve({
        ...partner,
        user_id: 7,
        invitation_token: digest,
        invitation_expires_at: expiresAt,
      }),
    );
    const result = await service.savePartner(
      user,
      { name: 'Grace', email: 'grace@example.com' },
      new Date('2026-07-18T12:00:00Z'),
    );
    const storedDigest = repository.save.mock.calls[0][2];
    expect(storedDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result.invitation_expires_at.toISOString()).toBe('2026-07-25T12:00:00.000Z');
    expect(emailService.deliver).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'partner_invitation', to: 'grace@example.com' }),
    );
  });

  test('prevents inviting the account owner', async () => {
    await expect(
      service.savePartner(user, { name: 'Ada', email: 'ADA@example.com' }),
    ).rejects.toMatchObject({ code: 'SELF_INVITATION' });
    expect(repository.save).not.toHaveBeenCalled();
  });

  test('rejects malformed and unknown tokens', async () => {
    await expect(service.getInvitation('not-a-token')).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
      status: 404,
    });
    repository.findByTokenDigest.mockResolvedValue(null);
    await expect(service.getInvitation('a'.repeat(64))).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });

  test('rejects an expired token', async () => {
    repository.findByTokenDigest.mockResolvedValue({
      ...invitation,
      invitation_expires_at: '2026-07-17T12:00:00Z',
    });
    await expect(
      service.getInvitation('a'.repeat(64), new Date('2026-07-18T12:00:00Z')),
    ).rejects.toMatchObject({ code: 'EXPIRED_TOKEN', status: 410 });
  });

  test('accepts once and sends confirmation without exposing account details', async () => {
    repository.findByTokenDigest.mockResolvedValue(invitation);
    repository.respond.mockResolvedValue({ ...invitation, invitation_status: 'accepted' });
    const result = await service.respondToInvitation(
      'a'.repeat(64),
      'accepted',
      new Date('2026-07-18T12:00:00Z'),
    );
    expect(repository.respond).toHaveBeenCalledWith(11, 'accepted');
    expect(result.invitation_status).toBe('accepted');
    expect(emailService.deliver).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'ada@example.com', type: 'invitation_accepted' }),
    );
  });

  test('declines without sending a confirmation email', async () => {
    repository.findByTokenDigest.mockResolvedValue(invitation);
    repository.respond.mockResolvedValue({ ...invitation, invitation_status: 'declined' });
    const result = await service.respondToInvitation(
      'a'.repeat(64),
      'declined',
      new Date('2026-07-18T12:00:00Z'),
    );
    expect(result.invitation_status).toBe('declined');
    expect(emailService.deliver).not.toHaveBeenCalled();
  });

  test('prevents a repeated response', async () => {
    repository.findByTokenDigest.mockResolvedValue({
      ...invitation,
      invitation_status: 'accepted',
    });
    await expect(
      service.respondToInvitation('a'.repeat(64), 'declined', new Date('2026-07-18T12:00:00Z')),
    ).rejects.toMatchObject({
      code: 'ALREADY_RESPONDED',
      status: 409,
    });
  });

  test('removal is scoped only by the authenticated user id', async () => {
    repository.remove.mockResolvedValue(true);
    await service.removePartner(user);
    expect(repository.remove).toHaveBeenCalledWith(7);
  });

  test('respects disabled workout email preferences', async () => {
    const partner = { invitation_status: 'accepted', email: 'grace@example.com' };
    await service.notifyWorkoutCompleted({
      user: { ...user, completion_emails_enabled: false },
      partner,
      session: { id: 1, verified_seconds: 1800 },
      date: '2026-07-18',
    });
    await service.notifyWorkoutMissed({
      user: { ...user, missed_emails_enabled: false },
      partner,
      session: { id: 2 },
      date: '2026-07-17',
    });
    expect(emailService.deliver).not.toHaveBeenCalled();
  });
});
