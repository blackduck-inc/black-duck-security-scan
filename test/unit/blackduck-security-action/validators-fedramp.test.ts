import * as os from 'os'
import {validateFedRAMPCommand, validateFedRAMPMode} from '../../../src/blackduck-security-action/validators'
import * as constants from '../../../src/application-constants'
import * as inputs from '../../../src/blackduck-security-action/inputs'

jest.mock('os', () => ({
  ...jest.requireActual('os'),
  arch: jest.fn()
}))

const VALID_BRIDGE_URL = `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/some/path/${constants.FEDRAMP_BRIDGE_FIPS_BUNDLE_NAME}/3.9.0/${constants.FEDRAMP_BRIDGE_FIPS_BUNDLE_NAME}-3.9.0-linux64.zip`

const originalPlatform = process.platform

function setInput(name: string, value: string): void {
  Object.defineProperty(inputs, name, {value, writable: true, configurable: true})
}

function setPlatform(platform: string): void {
  Object.defineProperty(process, 'platform', {value: platform})
}

beforeEach(() => {
  setPlatform('linux')
  ;(os.arch as jest.Mock).mockReturnValue('x64')
  setInput('FEDRAMP_MODE', 'true')
  setInput('POLARIS_SERVER_URL', '')
  setInput('BRIDGE_CLI_DOWNLOAD_URL', '')
  setInput('ENABLE_NETWORK_AIR_GAP', '')
})

afterAll(() => {
  setPlatform(originalPlatform)
})

describe('validateFedRAMPMode', () => {
  it('returns no errors when FedRAMP mode is unset', () => {
    setInput('FEDRAMP_MODE', '')
    setInput('POLARIS_SERVER_URL', 'http://not-fedramp.example.com')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('returns no errors when FedRAMP mode is false', () => {
    setInput('FEDRAMP_MODE', 'false')
    setInput('POLARIS_SERVER_URL', '')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('accepts a valid FedRAMP Polaris URL', () => {
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('does not validate the Polaris URL', () => {
    for (const url of ['https://polaris.example.com', 'http://polaris.example.com', 'not a url', '']) {
      setInput('POLARIS_SERVER_URL', url)
      expect(validateFedRAMPMode()).toEqual([])
    }
  })

  it('accepts a valid Bridge CLI download URL', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', VALID_BRIDGE_URL)
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('rejects a Bridge URL on an unapproved host', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', VALID_BRIDGE_URL.replace(constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0], 'evil.com'))
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('rejects a Bridge URL without "fips" in the zip file name', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/path/bridge-cli-bundle/3.9.0/bridge-cli-bundle-3.9.0-linux64.zip`)
    expect(validateFedRAMPMode()).toEqual([constants.FEDRAMP_BRIDGE_URL_INVALID_ERROR.replace('{0}', constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS.join(', '))])
  })

  it('rejects the standard win64 bundle URL', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'https://repo.blackduck.com/bds-integrations-release/com/blackduck/integration/bridge/binaries/bridge-cli-bundle/latest/bridge-cli-bundle-win64.zip')
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('accepts a win64 zip whose file name contains "fips"', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'https://repo.blackduck.com/bds-integrations-release/com/blackduck/integration/bridge/binaries/bridge-cli-bundle/latest/bridge-cli-fips-bundle-win64.zip')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('matches "fips" case-insensitively and anywhere in the file name', () => {
    for (const fileName of ['bridge-cli-FIPS-bundle-win64.zip', 'fips-bridge.zip', 'bridge-fips.zip', 'Bridge-Cli-Fips-Win64.ZIP']) {
      setInput('BRIDGE_CLI_DOWNLOAD_URL', `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/some/path/${fileName}`)
      expect(validateFedRAMPMode()).toEqual([])
    }
  })

  it('rejects "fips" appearing only in the folder, not in the zip file name', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/bridge-cli-fips-bundle/latest/bridge-cli-bundle-win64.zip`)
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('rejects "fips" appearing only in the query string', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/path/bridge-cli-bundle-win64.zip?name=fips`)
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('rejects a "fips" file name that is not a zip', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', `https://${constants.FEDRAMP_ALLOWED_BRIDGE_DOMAINS[0]}/path/bridge-cli-fips-bundle-win64.tar.gz`)
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('rejects a non-https Bridge URL', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', VALID_BRIDGE_URL.replace('https://', 'http://'))
    expect(validateFedRAMPMode()).toHaveLength(1)
  })

  it('does not include the Bridge URL in the error message', () => {
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'https://user:secret@evil.com/bridge.zip')
    expect(validateFedRAMPMode().join()).not.toContain('secret')
  })

  it('validates the Bridge URL when network air gap is also enabled', () => {
    setInput('ENABLE_NETWORK_AIR_GAP', 'true')
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'https://repo.blackduck.com/path/bridge-cli-bundle-win64.zip')
    expect(validateFedRAMPMode()).toHaveLength(1)
    setInput('BRIDGE_CLI_DOWNLOAD_URL', VALID_BRIDGE_URL)
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('does not apply FedRAMP Bridge URL rules when FedRAMP mode is off', () => {
    setInput('FEDRAMP_MODE', 'false')
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'http://evil.com/bridge-cli-bundle-win64.zip')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('rejects macOS Intel runners', () => {
    setPlatform('darwin')
    ;(os.arch as jest.Mock).mockReturnValue('x64')
    expect(validateFedRAMPMode()).toEqual([constants.FEDRAMP_MAC_INTEL_UNSUPPORTED_ERROR])
  })

  it('accepts macOS ARM runners', () => {
    setPlatform('darwin')
    ;(os.arch as jest.Mock).mockReturnValue('arm64')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('does not block macOS Intel when FedRAMP mode is off', () => {
    setInput('FEDRAMP_MODE', 'false')
    setPlatform('darwin')
    ;(os.arch as jest.Mock).mockReturnValue('x64')
    expect(validateFedRAMPMode()).toEqual([])
  })

  it('collects all errors together', () => {
    setPlatform('darwin')
    ;(os.arch as jest.Mock).mockReturnValue('x64')
    setInput('BRIDGE_CLI_DOWNLOAD_URL', 'http://evil.com/bridge.zip')
    expect(validateFedRAMPMode()).toHaveLength(2)
  })
})

describe('validateFedRAMPCommand', () => {
  it('returns no errors when FedRAMP mode is off', () => {
    setInput('FEDRAMP_MODE', 'false')
    expect(validateFedRAMPCommand('--stage polaris --input /tmp/input.json --polaris.accesstoken abc')).toEqual([])
  })

  it('accepts the allowed flags only', () => {
    expect(validateFedRAMPCommand('--stage polaris --input /tmp/input.json --diagnostics')).toEqual([])
  })

  it('rejects token arguments', () => {
    expect(validateFedRAMPCommand('--stage polaris --input /tmp/input.json --polaris.accesstoken abc')).toEqual([constants.FEDRAMP_TOKEN_ARGUMENT_ERROR])
  })

  it('does not include the command in the error', () => {
    expect(validateFedRAMPCommand('--stage polaris --token supersecret').join()).not.toContain('supersecret')
  })
})
