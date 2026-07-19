const path = require('path');
const ejs = require('ejs');

describe('EJS output encoding', () => {
  test('escapes user-controlled form values and validation messages', async () => {
    const payload = '"><script>alert(1)</script>';
    const html = await ejs.renderFile(path.join(__dirname, '../views/partials/form-input.ejs'), {
      errors: [{ path: 'email', msg: payload }],
      id: 'email',
      name: 'email',
      label: 'Email',
      type: 'email',
      value: payload,
      wrapperClass: '',
      required: true,
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
