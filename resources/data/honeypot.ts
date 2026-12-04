/**
 * The client half of the `honeypot` middleware on POST /register.
 *
 * A local copy of the framework's `createHoneypot()`: pages must not import
 * from `storage/framework/defaults`, which CI and deploy builds cannot
 * resolve. The register page creates one when it renders, feeds it whatever
 * lands in its hidden trap input, and spreads `fields()` into the JSON it
 * posts. `_hp` is what a bot typed into the input nobody can see, and
 * `_renderedMs` is how long the form was open; the middleware refuses the
 * first when it is filled and the second when it is under three seconds.
 */
export interface HoneypotFields {
  /** The hidden input's value. Empty for a person. */
  _hp: string
  /** Milliseconds between creating the honeypot and reading these fields. */
  _renderedMs: number
}

export interface HoneypotTrap {
  /** Record the hidden input's value. */
  set: (value: unknown) => void
  /** The two fields to send with the submission. */
  fields: () => HoneypotFields
}

export function createHoneypot(now: () => number = Date.now): HoneypotTrap {
  const openedAt = now()
  let value = ''
  return {
    set(next) {
      value = typeof next === 'string' ? next : ''
    },
    fields() {
      return { _hp: value, _renderedMs: Math.max(0, now() - openedAt) }
    },
  }
}
