const dashboardService = require('../services/dashboardService');
const missedWorkoutService = require('../services/missedWorkoutService');

async function showDashboard(request, response, next) {
  try {
    await missedWorkoutService.markForUser(request.user);
    const dashboard = await dashboardService.getDashboard(request.user);
    response.render('pages/dashboard', {
      title: 'Dashboard — Griv',
      description: 'Your Griv training dashboard.',
      dashboard,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { showDashboard };
