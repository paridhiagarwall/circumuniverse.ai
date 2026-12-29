import { approved } from './runtime.js';
// Explicit opt-in only. No transport is constructed until all inputs are validated.
const fail = () => { throw Error('Controlled email configuration or delivery invalid'); };
const single = value => typeof value === 'string' && value.length > 0 && !/[\x00-\x1f\x7f]/.test(value);
function address(value) {
  if (!single(value) || value.length > 180 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(value)) fail();
  return value;
}
export async function sendCapturedMail({ id, message } = {}, { env = process.env, transport } = {}) {
  if (!approved(env)) fail();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id ?? '')) fail();
  if (!message || Array.isArray(message)) fail();
  address(message.email);
  const purpose = message.purpose ?? 'recover';
  if (purpose === 'exists' ? message.token !== undefined : typeof message.token !== 'string' || !/^[a-f0-9]{64}$/.test(message.token)) fail();
  const subjects = { recover: 'Reset your CircumUniverse password', confirm: 'Confirm your CircumUniverse contact', invite: 'Join your CircumUniverse team', exists: 'You already have a CircumUniverse account' };
  if (!Object.hasOwn(subjects, purpose)) fail();
  // The link opens the page only. The token stays in the message, so it never reaches a server log or browser history.
  const [page, slug] = { recover: ['Reset password','reset-password'], confirm: ['Confirm email','confirm-email'], invite: ['Join team','join-team'], exists: ['Sign in','sign-in'] }[purpose];
  const site = env.GROWTH_SITE_URL?.replace(/\/$/, '');
  if (site && !/^https:\/\/[a-z0-9.-]+$/.test(site)) fail();
  const where = site ? `${site}/app/#/${slug}` : `the page "${page}" in CircumUniverse.`;
  const port = Number(env.SMTP_PORT);
  if (!/^\d+$/.test(env.SMTP_PORT ?? '') || !Number.isInteger(port) || port < 1 || port > 65535) fail();
  let config, from, to;
  if (env.GROWTH_EMAIL_MODE === 'smtp_capture') {
    if (env.SMTP_HOST !== '127.0.0.1' || env.SMTP_USER || env.SMTP_PASS) fail();
    config = { host: '127.0.0.1', port, secure: false, ignoreTLS: true };
    from = address(env.SMTP_FROM ?? 'growth@example.test');
    to = message.email;
  } else if (env.GROWTH_EMAIL_MODE === 'smtp_test') {
    if (!single(env.SMTP_HOST) || !/^(?=.{1,253}$)[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*$/.test(env.SMTP_HOST) || ![465,587].includes(port) || !single(env.SMTP_USER) || !single(env.SMTP_PASS)) fail();
    from = address(env.SMTP_FROM);
    to = address(env.GROWTH_SMTP_TEST_RECIPIENT);
    config = { host: env.SMTP_HOST, port, secure: port === 465, requireTLS: true, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' } };
  } else fail();
  const text = purpose === 'exists'
    ? `Somebody used this address to register. It already has an account, so nothing changed.\n\nTo use the account, open ${where}\nIf you forgot the password, choose "Reset password" there.\n\nIf this was not you, ignore this message.\n`
    : `Open ${where}\nEnter this one-time token:\n${message.token}\n\nIf you did not request this, ignore this message.\n`;
  const messageId = `<growth-${id.toLowerCase()}@growth.local>`;
  const mail = { from, to, envelope: { from, to: [to] }, subject: subjects[purpose], text: `${subjects[purpose]}\n\n${text}`, messageId, disableFileAccess: true, disableUrlAccess: true };
  const sender = transport ?? (await import('nodemailer')).default.createTransport({ ...config, disableFileAccess: true, disableUrlAccess: true, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000, logger: false, debug: false });
  const result = await sender.sendMail(mail);
  if (result.messageId !== messageId || result.accepted?.length !== 1 || result.accepted[0] !== to || result.rejected?.length) fail();
  return { messageId };
}
