const request = require('supertest');
const createApp = require('../app');
describe('privacy placeholders', () => {
  test.each(['/privacy', '/terms'])('%s clearly requires legal review', async (path) => {
    const response = await request(createApp()).get(path);
    expect(response.status).toBe(200);
    expect(response.text).toMatch(/requires? review/i);
  });
});
