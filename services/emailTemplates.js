function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function invitation({ ownerFirstName, partnerName, invitationUrl }) {
  const owner = escapeHtml(ownerFirstName);
  const partner = escapeHtml(partnerName);
  const url = escapeHtml(invitationUrl);
  return {
    subject: `${owner} invited you to keep them accountable on Griv`,
    text: `Hi ${partner}, ${owner} invited you to be their accountability partner on Griv. Respond here: ${invitationUrl}`,
    html: `<p>Hi ${partner},</p><p><strong>${owner}</strong> invited you to be their accountability partner on Griv.</p><p><a href="${url}">Accept or decline invitation</a></p>`,
  };
}

function accepted({ ownerFirstName, partnerName }) {
  return {
    subject: `${partnerName} accepted your Griv invitation`,
    text: `Hi ${ownerFirstName}, ${partnerName} accepted your accountability invitation.`,
    html: `<p>Hi ${escapeHtml(ownerFirstName)},</p><p><strong>${escapeHtml(partnerName)}</strong> accepted your accountability invitation.</p>`,
  };
}

function workoutCompleted({ partnerName, ownerFirstName, date, verifiedMinutes }) {
  return {
    subject: `${ownerFirstName} completed a workout`,
    text: `Hi ${partnerName}, ${ownerFirstName} completed ${verifiedMinutes} verified minutes on ${date}.`,
    html: `<p>Hi ${escapeHtml(partnerName)},</p><p><strong>${escapeHtml(ownerFirstName)}</strong> completed ${Number(verifiedMinutes)} verified minutes on ${escapeHtml(date)}.</p>`,
  };
}

function workoutMissed({ partnerName, ownerFirstName, date }) {
  return {
    subject: `${ownerFirstName} missed a scheduled workout`,
    text: `Hi ${partnerName}, ${ownerFirstName} missed their scheduled workout on ${date}.`,
    html: `<p>Hi ${escapeHtml(partnerName)},</p><p><strong>${escapeHtml(ownerFirstName)}</strong> missed their scheduled workout on ${escapeHtml(date)}.</p>`,
  };
}

module.exports = { invitation, accepted, workoutCompleted, workoutMissed };
