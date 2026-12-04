import { route } from '@stacksjs/router'

/**
 * Auth endpoints, re-registered at the root with `.skipCsrf()`.
 *
 * These use the framework's default Auth actions (resolved by string), but the
 * defaults are CSRF-gated — which blocks the same-origin `fetch()` from the
 * login/register pages. Token auth is CSRF-immune (bearer tokens aren't sent
 * automatically by the browser the way cookies are), so skipping CSRF here is
 * safe; the rate limits are kept. User route files load before the framework
 * defaults, so these win on the duplicate method+path.
 */
route.post('/login', 'Actions/Auth/LoginAction').skipCsrf().rateLimit(5, 'minute')
// `honeypot:strict`: the page sends the trap and timing fields (register.stx),
// so a request without them was posted straight at the endpoint. On a Stacks
// release without strict mode the parameter is ignored and the trap and timing
// checks still run.
route.post('/register', 'Actions/Auth/RegisterAction').middleware('honeypot:strict').skipCsrf().rateLimit(3, 'minute')
route.post('/logout', 'Actions/Auth/LogoutAction').skipCsrf()

// Second step of a 2FA login: the login page posts the challenge token + TOTP
// code here. Dormant until an account has 2FA enabled, but registered so a
// 2FA-enabled account can complete sign-in rather than lock out at the
// `requires_two_factor` response from LoginAction.
route.post('/verify-two-factor-login', 'Actions/Auth/VerifyTwoFactorLoginAction').skipCsrf().rateLimit(10, 'minute')

/**
 * Password reset (#34).
 *
 * These had to be registered here, not merely enabled: NO framework default route is
 * mounted in this app. Verified by probing routes this file does not declare --
 * /verify-two-factor-login, /logout-all, /generate-two-factor-secret and /auth/tokens
 * all return 404. Only ACTIONS resolve from @stacksjs/defaults by string, which is why
 * the handlers below exist without a single file in app/Actions/Password/.
 *
 * That is also why the issue's premise ("the backend exists, nothing renders it") was
 * only half right: the actions existed, the routes did not.
 *
 * Rate limits mirror the framework's own for these endpoints. /forgot is the tightest
 * because it triggers a mailer hop, so it is the most abusable as an amplifier.
 *
 * NOTE the enumeration leak in SendPasswordResetEmailAction: it answers 404 "No account
 * found with this email address." for an unknown address and 200 for a known one, which
 * turns this into an account-existence oracle. Filed upstream. The forgot-password page
 * renders one neutral message for BOTH outcomes so the app does not pass the leak on --
 * see resources/views/forgot-password.stx.
 */
route.post('/password/forgot', 'Actions/Password/SendPasswordResetEmailAction').skipCsrf().rateLimit(3, 'minute')
route.post('/password/reset', 'Actions/Password/PasswordResetAction').skipCsrf().rateLimit(5, 'minute')
route.post('/password/verify-token', 'Actions/Password/VerifyResetTokenAction').skipCsrf().rateLimit(10, 'minute')

/**
 * Two-factor enrollment for the account page. These resolve to the framework's
 * own JSON actions in @stacksjs/defaults (Actions/Auth/*), the same way the
 * password actions above resolve - this app vendors no defaults tree, only the
 * package. They are registered explicitly rather than left to framework-default
 * registration, which this app does not mount at all (see the password note).
 *
 * generate-two-factor-secret makes a fresh secret, stashes it server-side with a
 * short TTL, and returns the otpauth URI + secret for the authenticator app;
 * enable-two-factor verifies the 6-digit code against that stash and only then
 * persists users.two_factor_secret, so the server never trusts a client-supplied
 * secret; disable-two-factor re-confirms the account password first, because
 * turning a second factor off is the first thing a session thief would try.
 *
 * .middleware('auth') matches /api/me: the auth middleware stamps request.user()
 * from the HttpOnly `auth-token` cookie the dashboard sends. skipCsrf stays - the
 * same-origin fetch carries the cookie but no double-submit token (SameSite is the
 * cross-site guard), exactly as /login and /logout above.
 */
route.post('/generate-two-factor-secret', 'Actions/Auth/GenerateTwoFactorSecretAction').middleware('auth').skipCsrf().rateLimit(10, 'minute')
route.post('/enable-two-factor', 'Actions/Auth/EnableTwoFactorAction').middleware('auth').skipCsrf().rateLimit(10, 'minute')
route.post('/disable-two-factor', 'Actions/Auth/DisableTwoFactorAction').middleware('auth').skipCsrf().rateLimit(10, 'minute')

// GET API endpoints must sit under /api/** — the view process only reverse
// proxies non-GET requests and the /api/** prefix through to this API process.
// A bare GET like /me would be swallowed by the view server's page routing.
//
// .middleware('auth') so the auth middleware's cookie branch stamps the
// authenticated user from the `auth-token` cookie: the dashboard/account pages
// call this with a credentialed fetch and no Authorization header. External
// bearer callers still authenticate through the same middleware. skipCsrf
// stays: a GET carries no CSRF token and token/cookie auth is CSRF-immune.
route.get('/api/me', 'Actions/MeAction').middleware('auth').skipCsrf()

// Social sign-in (GitHub, Google) via the native @stacksjs/socials drivers.
// Under /api/** so the GET redirect + provider callback reach this process.
route.get('/api/auth/{provider}/redirect', 'Actions/Auth/SocialRedirectAction').skipCsrf()
route.get('/api/auth/{provider}/callback', 'Actions/Auth/SocialCallbackAction').skipCsrf()

// Billing (Stripe). Checkout requires an authenticated user (bearer token);
// the webhook is a Stripe callback so it skips CSRF and auth.
route.post('/payments/checkout', 'Actions/Payment/CreateCheckoutAction').middleware('auth').skipCsrf()
route.post('/webhooks/stripe', 'Actions/StripeWebhookAction').skipCsrf()
