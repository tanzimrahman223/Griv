const crypto = require('crypto');
const accountabilityRepository = require('../models/accountabilityRepository');
const emailService = require('./emailService');
const templates = require('./emailTemplates');

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function serviceError(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function createToken(now = new Date()) {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    digest: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
  };
}

function tokenDigest(token) {
  if (!/^[a-f0-9]{64}$/i.test(token || '')) return null;
  return crypto.createHash('sha256').update(token).digest('hex');
}

function invitationUrl(token) {
  const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  return `${base}/accountability/invitations/${token}`;
}

async function sendInvitation(user, partner, token) {
  return emailService.deliver({
    userId: user.id,
    to: partner.email,
    type: 'partner_invitation',
    template: templates.invitation({
      ownerFirstName: user.first_name,
      partnerName: partner.name,
      invitationUrl: invitationUrl(token),
    }),
  });
}

async function savePartner(user, input, now = new Date()) {
  if (input.email.toLowerCase() === user.email.toLowerCase()) {
    throw serviceError('SELF_INVITATION', 'You cannot invite yourself.');
  }
  const generated = createToken(now);
  const partner = await accountabilityRepository.save(
    user.id,
    input,
    generated.digest,
    generated.expiresAt,
  );
  await sendInvitation(user, partner, generated.token);
  return partner;
}

async function resendInvitation(user, now = new Date()) {
  const generated = createToken(now);
  const partner = await accountabilityRepository.refreshInvitation(
    user.id,
    generated.digest,
    generated.expiresAt,
  );
  if (!partner) throw serviceError('PARTNER_NOT_FOUND', 'Add a partner first.', 404);
  await sendInvitation(user, partner, generated.token);
  return partner;
}

async function removePartner(user) {
  return accountabilityRepository.remove(user.id);
}

async function getInvitation(token, now = new Date()) {
  const digest = tokenDigest(token);
  if (!digest) throw serviceError('INVALID_TOKEN', 'This invitation link is invalid.', 404);
  const invitation = await accountabilityRepository.findByTokenDigest(digest);
  if (!invitation) throw serviceError('INVALID_TOKEN', 'This invitation link is invalid.', 404);
  if (new Date(invitation.invitation_expires_at) <= now) {
    throw serviceError('EXPIRED_TOKEN', 'This invitation has expired.', 410);
  }
  return invitation;
}

async function respondToInvitation(token, decision, now = new Date()) {
  if (!['accepted', 'declined'].includes(decision)) {
    throw serviceError('INVALID_DECISION', 'Invalid invitation response.');
  }
  const invitation = await getInvitation(token, now);
  if (invitation.invitation_status !== 'pending') {
    throw serviceError('ALREADY_RESPONDED', 'This invitation has already been answered.', 409);
  }
  const updated = await accountabilityRepository.respond(invitation.id, decision);
  if (!updated)
    throw serviceError('ALREADY_RESPONDED', 'This invitation can no longer be answered.', 409);
  if (decision === 'accepted') {
    try {
      await emailService.deliver({
        userId: invitation.user_id,
        to: invitation.owner_email,
        type: 'invitation_accepted',
        template: templates.accepted({
          ownerFirstName: invitation.owner_first_name,
          partnerName: invitation.name,
        }),
      });
    } catch (error) {
      console.error('Accepted-invitation confirmation failed', {
        code: error.code || 'EMAIL_DELIVERY_ERROR',
      });
    }
  }
  return { ...invitation, invitation_status: decision };
}

async function notifyWorkoutCompleted({ user, partner, session, date }) {
  if (partner?.invitation_status !== 'accepted' || user.completion_emails_enabled === false)
    return null;
  return emailService.deliver({
    userId: user.id,
    workoutSessionId: session.id,
    to: partner.email,
    type: 'workout_completed',
    template: templates.workoutCompleted({
      partnerName: partner.name,
      ownerFirstName: user.first_name,
      date,
      verifiedMinutes: Math.floor(Number(session.verified_seconds) / 60),
    }),
  });
}

async function notifyWorkoutMissed({ user, partner, session, date }) {
  if (partner?.invitation_status !== 'accepted' || user.missed_emails_enabled === false)
    return null;
  return emailService.deliver({
    userId: user.id,
    workoutSessionId: session.id,
    to: partner.email,
    type: 'workout_missed',
    template: templates.workoutMissed({
      partnerName: partner.name,
      ownerFirstName: user.first_name,
      date,
    }),
  });
}

module.exports = {
  createToken,
  tokenDigest,
  savePartner,
  resendInvitation,
  removePartner,
  getInvitation,
  respondToInvitation,
  notifyWorkoutCompleted,
  notifyWorkoutMissed,
};
