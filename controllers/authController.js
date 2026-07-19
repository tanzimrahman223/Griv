const passport = require('passport');
const { validationResult } = require('express-validator');
const authService = require('../services/authService');

const pages = {
  register: { title: 'Create account — Griv', description: 'Create your Griv account.' },
  login: { title: 'Log in — Griv', description: 'Log in to your Griv account.' },
};

function formValues(request) {
  return {
    firstName: request.body.firstName || '',
    lastName: request.body.lastName || '',
    email: request.body.email || '',
  };
}

function showRegister(_request, response) {
  response.render('auth/register', { ...pages.register, errors: [], values: {} });
}

function showLogin(_request, response) {
  response.render('auth/login', { ...pages.login, errors: [], values: {} });
}

function regenerateSession(request) {
  return new Promise((resolve, reject) =>
    request.session.regenerate((error) => (error ? reject(error) : resolve())),
  );
}

function logIn(request, user) {
  return new Promise((resolve, reject) =>
    request.login(user, (error) => (error ? reject(error) : resolve())),
  );
}

async function register(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).render('auth/register', {
      ...pages.register,
      errors: errors.array(),
      values: formValues(request),
    });
  }
  try {
    const user = await authService.registerUser({
      firstName: request.body.firstName,
      lastName: request.body.lastName,
      email: request.body.email,
      password: request.body.password,
      timezone: 'UTC',
    });
    await regenerateSession(request);
    await logIn(request, user);
    request.session.flash = {
      type: 'success',
      message: 'Account created. Your standard starts now.',
    };
    return response.redirect('/dashboard');
  } catch (error) {
    if (error.code === '23505') {
      return response.status(409).render('auth/register', {
        ...pages.register,
        errors: [{ path: 'email', msg: 'An account with that email already exists.' }],
        values: formValues(request),
      });
    }
    return next(error);
  }
}

function login(request, response, next) {
  const errors = validationResult(request);
  if (!errors.isEmpty()) {
    return response.status(422).render('auth/login', {
      ...pages.login,
      errors: errors.array(),
      values: { email: request.body.email || '' },
    });
  }
  return passport.authenticate('local', async (error, user) => {
    if (error) return next(error);
    if (!user) {
      return response.status(401).render('auth/login', {
        ...pages.login,
        errors: [{ path: 'credentials', msg: 'Email or password is incorrect.' }],
        values: { email: request.body.email },
      });
    }
    try {
      await regenerateSession(request);
      await logIn(request, user);
      request.session.flash = { type: 'success', message: `Welcome back, ${user.first_name}.` };
      return response.redirect('/dashboard');
    } catch (loginError) {
      return next(loginError);
    }
  })(request, response, next);
}

function logout(request, response, next) {
  request.logout((logoutError) => {
    if (logoutError) return next(logoutError);
    return request.session.destroy((sessionError) => {
      if (sessionError) return next(sessionError);
      response.clearCookie('griv.sid');
      return response.redirect('/?loggedOut=1');
    });
  });
}

module.exports = { showRegister, showLogin, register, login, logout };
