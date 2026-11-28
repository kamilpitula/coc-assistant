import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { resolveCertPassword } from './certPassword.ts'

const FILE = 'e2e/.certs/dev-cert.password'

describe('resolveCertPassword', () => {
  it('prefers a non-empty env value', () => {
    assert.deepEqual(
      resolveCertPassword(' from-env ', () => 'from-file', FILE),
      { found: true, password: 'from-env', source: 'env' },
    )
  })

  it('falls back to the password file when the env value is unset or blank', () => {
    const expected = { found: true, password: 'from-file', source: 'file' }
    assert.deepEqual(resolveCertPassword(undefined, () => 'from-file\n', FILE), expected)
    assert.deepEqual(resolveCertPassword('  ', () => 'from-file', FILE), expected)
  })

  it('reports a missing file', () => {
    const result = resolveCertPassword(undefined, () => undefined, FILE)
    assert.deepEqual(result, {
      found: false,
      problem: `COC_E2E_CERT_PASSWORD is unset and ${FILE} does not exist.`,
    })
  })

  it('reports an empty file', () => {
    assert.deepEqual(resolveCertPassword(undefined, () => ' \n', FILE), {
      found: false,
      problem: `${FILE} is empty.`,
    })
  })
})
