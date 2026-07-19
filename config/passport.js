const { Strategy: LocalStrategy } = require('passport-local');
const authService = require('../services/authService');
const userRepository = require('../models/userRepository');

function configurePassport(passport) {
  passport.use(
    new LocalStrategy(
      { usernameField: 'email', passwordField: 'password' },
      async (email, password, done) => {
        try {
          const user = await authService.verifyCredentials(email, password);
          return done(null, user || false);
        } catch (error) {
          return done(error);
        }
      },
    ),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await userRepository.findUserById(id);
      done(null, user || false);
    } catch (error) {
      done(error);
    }
  });
}

module.exports = configurePassport;
