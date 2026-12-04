// Signup spam reached a sibling app: names like "Rekor 70.000 TL bonus!
// https://bit.ly/..." registered against victims' addresses, so the welcome
// email delivered the link. These pin the layers that stop it here: the app's
// own name check, and the wiring that puts the framework honeypot on signup.
import { describe, expect, it } from 'bun:test'
import { nameContainsLink } from '../../app/Support/signup-guard'
import { createHoneypot } from '../../resources/data/honeypot'

const spamNames = [
  '💰Rekor 70.000 TL bonus! Ucretsiz hesabini ac ve parayi aninda katla! https://bit.ly/4gqgm1l 💰',
  'Free bonus at www.example-casino.ru',
  'claim example.ru/bonus',
]
const realNames = ['Ada Lovelace', 'J.R.R. Tolkien', 'Mary-Jane O\'Neil', 'Zoë Saldaña', 'Glenn Michael Torregosa']

describe('signup spam', () => {
  it('spots a link in a name and leaves real names alone', () => {
    for (const name of spamNames) expect(nameContainsLink(name)).toBe(true)
    for (const name of realNames) expect(nameContainsLink(name)).toBe(false)
  })

  it('reports the trap value and how long the form was open', () => {
    let clock = 1_000
    const honeypot = createHoneypot(() => clock)
    clock = 4_500
    expect(honeypot.fields()).toEqual({ _hp: '', _renderedMs: 3_500 })
    honeypot.set('http://spam.example')
    expect(honeypot.fields()._hp).toBe('http://spam.example')
  })

  it('guards POST /register and registers the middleware alias', async () => {
    expect(await Bun.file('routes/auth.ts').text()).toContain('route.post(\'/register\', \'Actions/Auth/RegisterAction\').middleware(\'honeypot:strict\')')
    expect(await Bun.file('app/Middleware.ts').text()).toContain('\'honeypot\': \'Honeypot\'')
  })

  it('checks the name before registering, so no welcome email goes out', async () => {
    const action = await Bun.file('app/Actions/Auth/RegisterAction.ts').text()
    expect(action.indexOf('nameContainsLink(name)')).toBeGreaterThan(-1)
    expect(action.indexOf('nameContainsLink(name)')).toBeLessThan(action.indexOf('await register('))
  })

  it('sends the trap and timing fields from the signup page', async () => {
    const page = await Bun.file('resources/views/register.stx').text()
    expect(page).toContain('...honeypot.fields()')
    expect(page).toContain('@input="honeypot.set($event.target.value)"')
    expect(page).not.toContain('storage/framework/defaults')
  })
})
