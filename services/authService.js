const bcrypt = require('bcrypt');
const userRepository = require('../models/userRepository');

const BCRYPT_ROUNDS = 12;

async function registerUser({ firstName, lastName, email, password, timezone }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  return userRepository.createUser({ firstName, lastName, email, passwordHash, timezone });
}

async function verifyCredentials(email, password) {
  const user = await userRepository.findUserByEmail(email);
  if (!user) {
    await bcrypt.compare(
      password,
      '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv',
    );
    return null;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return null;

  const safeUser = { ...user };
  delete safeUser.password_hash;
  return safeUser;
}

module.exports = { registerUser, verifyCredentials };
