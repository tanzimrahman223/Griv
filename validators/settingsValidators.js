const { body } = require('express-validator');

function validTimezone(value) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    throw new Error('Choose a valid timezone.');
  }
}

const profileValidators = [
  body('firstName').trim().isLength({ min: 1, max: 100 }).withMessage('Enter your first name.'),
  body('lastName').trim().isLength({ min: 1, max: 100 }).withMessage('Enter your last name.'),
  body('timezone').trim().isLength({ min: 1, max: 100 }).custom(validTimezone),
];

const passwordValidators = [
  body('currentPassword').isString().notEmpty().withMessage('Enter your current password.'),
  body('newPassword')
    .isLength({ min: 12, max: 128 })
    .withMessage('New password must be between 12 and 128 characters.')
    .matches(/[a-z]/)
    .withMessage('New password must include a lowercase letter.')
    .matches(/[A-Z]/)
    .withMessage('New password must include an uppercase letter.')
    .matches(/[0-9]/)
    .withMessage('New password must include a number.'),
  body('passwordConfirmation').custom((value, { req }) => {
    if (value !== req.body.newPassword) throw new Error('New passwords must match.');
    return true;
  }),
];

const preferenceValidators = [
  body('completionEmails').optional().equals('on'),
  body('missedEmails').optional().equals('on'),
];

const privacyValidators = [
  body('retentionDays')
    .isInt()
    .custom((value) => ['30', '90', '180', '365'].includes(String(value)))
    .withMessage('Choose an available retention period.'),
];

const deletionValidators = [
  body('currentPassword').isString().notEmpty().withMessage('Enter your current password.'),
  body('confirmationPhrase')
    .equals('DELETE MY ACCOUNT')
    .withMessage('Type DELETE MY ACCOUNT exactly to confirm.'),
];

module.exports = {
  profileValidators,
  passwordValidators,
  preferenceValidators,
  privacyValidators,
  deletionValidators,
};
