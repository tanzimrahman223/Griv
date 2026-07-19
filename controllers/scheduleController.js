const { validationResult } = require('express-validator');
const scheduleService = require('../services/scheduleService');

function scheduleFromBody(body) {
  return scheduleService.days.map(({ weekday, name }) => ({
    weekday,
    name,
    isActive: body[`required_${weekday}`] === 'on',
    requiredMinutes: Number(body[`minutes_${weekday}`]) || 45,
  }));
}

function render(response, schedule, errors = [], status = 200, isEdit = false) {
  return response.status(status).render('schedule/setup', {
    title: `${isEdit ? 'Edit' : 'Set up'} schedule — Griv`,
    description: 'Set your required weekly workout schedule.',
    schedule,
    errors,
    isEdit,
  });
}

async function showSetup(request, response, next) {
  try {
    const schedule = await scheduleService.getSchedule(request.user.id);
    const isEdit = schedule.some((day) => day.isActive);
    return render(response, schedule, [], 200, isEdit);
  } catch (error) {
    return next(error);
  }
}

async function showEdit(request, response, next) {
  try {
    return render(response, await scheduleService.getSchedule(request.user.id), [], 200, true);
  } catch (error) {
    return next(error);
  }
}

async function save(request, response, next) {
  const schedule = scheduleFromBody(request.body);
  const errors = validationResult(request);
  if (!errors.isEmpty()) return render(response, schedule, errors.array(), 422, true);

  try {
    await scheduleService.saveSchedule(request.user.id, schedule);
    request.session.flash = { type: 'success', message: 'Weekly schedule saved.' };
    return response.redirect('/dashboard');
  } catch (error) {
    if (error.code === 'SCHEDULE_DAY_REQUIRED') {
      return render(response, schedule, [{ msg: error.message }], 422, true);
    }
    return next(error);
  }
}

module.exports = { showSetup, showEdit, save };
