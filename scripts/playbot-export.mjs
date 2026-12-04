import {createHash} from 'node:crypto';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describeSource} from './managed-runtime.js';

const MODULE = 'playbot-contract.mjs', TYPES = 'playbot-contract.d.mts', PIN = 'PLAYBOT_VERSION.json';
const NAMES = [PIN, MODULE, TYPES].sort(), SCHEMA = 'agent-tests/playbot-pin@1';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const assert = (ok, message) => { if (!ok) throw Error(message); };
const regular = path => { const stat = lstatSync(path); assert(stat.isFile() && !stat.isSymbolicLink(), 'Pin files must be physical regular files'); };
const directory = path => { const stat = lstatSync(path); assert(stat.isDirectory() && !stat.isSymbolicLink(), 'Pin directory must be physical'); };
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
function contractPayloads(root) {
  const moduleBytes = Buffer.from(readFileSync(join(root, 'scripts', MODULE), 'utf8').replaceAll('\r\n', '\n'));
  const typesBytes = Buffer.from(readFileSync(join(root, 'scripts', TYPES), 'utf8').replaceAll('\r\n', '\n'));
  return {moduleBytes, typesBytes, sha256: sha(moduleBytes), typesSha256: sha(typesBytes)};
}
const sameContract = (left, right) => left.sha256 === right.sha256 && left.typesSha256 === right.typesSha256;
function inventory(path) {
  if (!existsSync(path)) return null;
  directory(path);
  const names = readdirSync(path).sort();
  assert(names.every(name => NAMES.includes(name)), 'Refusing foreign files in Playbot pin directory');
  return names.map(name => { const file = join(path, name); regular(file); return {name, sha256: sha(readFileSync(file))}; });
}
function metadata(path) {
  regular(join(path, PIN));
  const pin = JSON.parse(readFileSync(join(path, PIN), 'utf8'));
  const keys = ['schema','version','contractVersion','sourceFingerprint','sha256','file','types','typesSha256'].sort();
  assert(same(Object.keys(pin).sort(), keys) && pin.schema === SCHEMA, 'Unsupported Playbot pin schema');
  assert(/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(pin.version) && pin.contractVersion === 1 && pin.file === MODULE && pin.types === TYPES, 'Unsupported Playbot pin version/module');
  for (const name of ['sourceFingerprint','sha256','typesSha256']) assert(/^[a-f0-9]{64}$/.test(pin[name]), 'Invalid Playbot pin digest');
  return pin;
}
export function verifyPlaybotPin(output, {source, requireCurrent = false} = {}) {
  output = resolve(output);
  const files = inventory(output);
  assert(files !== null && same(files.map(row => row.name), NAMES), 'Incomplete Playbot pin inventory');
  const pin = metadata(output);
  assert(sha(readFileSync(join(output, MODULE))) === pin.sha256, 'Playbot module digest mismatch');
  assert(sha(readFileSync(join(output, TYPES))) === pin.typesSha256, 'Playbot declaration digest mismatch');
  assert(!requireCurrent || source !== undefined, 'requireCurrent requires a producer source');
  let current = null, drift;
  if (source !== undefined) {
    const producer = describeSource(source);
    const contract = contractPayloads(producer.source);
    assert(contract.sha256 === pin.sha256, 'Pin does not match the actual producer module digest');
    assert(contract.typesSha256 === pin.typesSha256, 'Pin does not match the actual producer declaration digest');
    assert(sameContract(contractPayloads(producer.source), contract), 'Producer contract changed during pin verification');
    current = pin.contractVersion === 1 && contract.sha256 === pin.sha256 && contract.typesSha256 === pin.typesSha256;
    assert(!requireCurrent || current, 'Playbot contract mismatch');
    if (pin.version !== producer.version || pin.sourceFingerprint !== producer.fingerprint) {
      drift = {pinVersion: pin.version, producerVersion: producer.version, pinSourceFingerprint: pin.sourceFingerprint, producerSourceFingerprint: producer.fingerprint, bytesIdentical: true};
    }
  }
  return {valid: true, current, pin, ...(drift ? {drift} : {})};
}

/** Explicit export owns module, declarations and metadata. Read-only verification never repairs them. */
export function exportPlaybot(source, output) {
  const producer = describeSource(source), contract = contractPayloads(producer.source);
  const pin = {schema: SCHEMA, version: producer.version, contractVersion: 1, sourceFingerprint: producer.fingerprint, sha256: contract.sha256, file: MODULE, types: TYPES, typesSha256: contract.typesSha256};
  const pinBytes = Buffer.from(JSON.stringify(pin, null, 2) + '\n');
  output = resolve(output);
  const before = inventory(output), expected = [{name: PIN, sha256: sha(pinBytes)}, {name: MODULE, sha256: contract.sha256}, {name: TYPES, sha256: contract.typesSha256}].sort((a, b) => a.name < b.name ? -1 : 1);
  const existing = before?.length ? metadata(output) : null; // Refuse replacing an unrelated or unsupported pair.
  const digest = name => before?.find(row => row.name === name)?.sha256;
  const contractCurrent = before !== null && same(before.map(row => row.name), NAMES)
    && existing !== null && existing.contractVersion === 1
    && existing.sha256 === contract.sha256 && existing.typesSha256 === contract.typesSha256
    && digest(MODULE) === contract.sha256 && digest(TYPES) === contract.typesSha256;
  if (contractCurrent) {
    assert(sameContract(contractPayloads(producer.source), contract), 'Producer contract changed during pin check');
    return {changed: false, output, ...verifyPlaybotPin(output, {source: producer.source, requireCurrent: true})};
  }
  const parent = dirname(output); mkdirSync(parent, {recursive: true}); directory(parent);
  const stage = mkdtempSync(join(realpathSync(parent), '.playbot-export-')), backup = stage + '.previous';
  const cleanup = path => {
    if (!existsSync(path)) return;
    const files = inventory(path);
    for (const row of files) unlinkSync(join(path, row.name));
    rmdirSync(path);
  };
  let movedOld = false, published = false, result;
  try {
    writeFileSync(join(stage, MODULE), contract.moduleBytes, {flag: 'wx'}); writeFileSync(join(stage, TYPES), contract.typesBytes, {flag: 'wx'}); writeFileSync(join(stage, PIN), pinBytes, {flag: 'wx'});
    assert(same(inventory(stage), expected), 'Staged Playbot pin bytes changed');
    assert(sameContract(contractPayloads(producer.source), contract), 'Producer contract changed during export');
    assert(same(inventory(output), before), 'Existing Playbot pin changed during export');
    if (before !== null) { renameSync(output, backup); movedOld = true; }
    renameSync(stage, output); published = true;
    result = verifyPlaybotPin(output, {source: producer.source, requireCurrent: true});
  } catch (error) {
    if (published) { renameSync(output, stage); published = false; }
    if (movedOld && existsSync(backup)) { renameSync(backup, output); movedOld = false; }
    throw error;
  } finally {
    cleanup(stage);
  }
  // Publication is accepted. A partially removed old backup cannot be restored.
  // Keep the verified new pin and report any owned backup left for inspection.
  if (movedOld) {
    try { cleanup(backup); }
    catch (error) { return {changed: true, output, ...result, cleanupWarning: error.message, retainedBackup: backup}; }
  }
  return {changed: true, output, ...result};
}

function isEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    // Node resolves module URLs through directory aliases; argv can retain them.
    return relative(realpathSync.native(resolve(process.argv[1])), realpathSync.native(fileURLToPath(import.meta.url))) === '';
  } catch { return false; } // An importing host may supply a nonexistent argv path.
}

if (isEntrypoint()) {
  try {
    const args = process.argv.slice(2), options = new Map();
    for (let index = 0; index < args.length; index++) {
      const arg = args[index];
      assert(['--out', '--verify', '--require-current'].includes(arg) && !options.has(arg), 'Unknown or duplicate Playbot export arguments');
      if (arg === '--out') {
        const value = args[++index];
        assert(value && !value.startsWith('--'), 'Usage: playbot-export --out <directory> [--verify [--require-current]]');
        options.set(arg, value);
      } else options.set(arg, true);
    }
    assert(options.has('--out'), 'Usage: playbot-export --out <directory> [--verify [--require-current]]');
    const verify = options.has('--verify'), requireCurrent = options.has('--require-current');
    assert(!requireCurrent || verify, '--require-current requires --verify');
    const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    console.log(JSON.stringify(verify ? verifyPlaybotPin(options.get('--out'), {source, requireCurrent}) : exportPlaybot(source, options.get('--out'))));
  } catch (error) {
    console.error(JSON.stringify({error: {code: 'E_PLAYBOT_PIN', message: error.message}})); process.exitCode = 1;
  }
}
