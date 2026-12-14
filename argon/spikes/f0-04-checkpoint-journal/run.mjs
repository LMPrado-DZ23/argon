import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const faults = ['after-intent', 'after-temp', 'after-rename'];
const repetitions = 5;
const before = Buffer.from('before-checkpoint\n');
const after = Buffer.from('after-checkpoint\n');

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const die = (message) => { throw new Error(message); };

function openDatabase(root) {
  const db = new DatabaseSync(join(root, 'state.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  const journalMode = db.prepare('PRAGMA journal_mode').get().journal_mode;
  const synchronous = db.prepare('PRAGMA synchronous').get().synchronous;
  if (String(journalMode).toLowerCase() !== 'wal' || synchronous !== 2) {
    db.close();
    die(`sqlite pragmas not applied: journal_mode=${journalMode}; synchronous=${synchronous}`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS op_journal(
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      op_id TEXT NOT NULL,
      phase TEXT NOT NULL CHECK(phase IN('INTENT','COMMITTED','ABORTED','ROLLED_BACK','CONFLICT','UNRECOVERABLE','RECONCILE_SUMMARY')),
      payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
      ts INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checkpoint(
      id TEXT PRIMARY KEY, op_id TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      coverage TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checkpoint_entry(
      id INTEGER PRIMARY KEY, checkpoint_id TEXT NOT NULL, path TEXT NOT NULL,
      before_hash TEXT, after_hash TEXT, before_size INTEGER, after_size INTEGER,
      tmp_name TEXT, bak_name TEXT
    );
    CREATE TABLE IF NOT EXISTS event_outbox(
      stream TEXT NOT NULL, seq INTEGER NOT NULL, topic TEXT NOT NULL,
      payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
      PRIMARY KEY(stream, seq)
    );
  `);
  return db;
}

function appendJournal(db, opId, phase, payload) {
  db.prepare('INSERT INTO op_journal(op_id, phase, payload_json, ts) VALUES (?, ?, ?, ?)')
    .run(opId, phase, JSON.stringify(payload), Date.now());
}

function appendEvent(db, topic, payload) {
  const seq = db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM event_outbox WHERE stream = ?').get('app').next;
  db.prepare('INSERT INTO event_outbox(stream, seq, topic, payload_json) VALUES (?, ?, ?, ?)')
    .run('app', seq, topic, JSON.stringify(payload));
}

function maybeStop(fault, point) {
  if (fault === point) process.exit(17);
}

function child(root, fault) {
  const db = openDatabase(root);
  const opId = `op-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const checkpointId = `checkpoint-${opId}`;
  const target = join(root, 'project', 'target.txt');
  const tmp = join(root, 'project', `.argon-tmp-${opId}-0`);
  const bak = join(root, 'project', `.argon-bak-${opId}-0`);
  const payload = { path: 'target.txt', beforeHash: hash(before), afterHash: hash(after), tmpName: tmp, bakName: bak };
  db.exec('BEGIN IMMEDIATE');
  db.prepare('INSERT INTO checkpoint(id, op_id, status, coverage, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(checkpointId, opId, 'pending', 'full', Date.now());
  db.prepare('INSERT INTO checkpoint_entry(checkpoint_id, path, before_hash, after_hash, before_size, after_size, tmp_name, bak_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(checkpointId, 'target.txt', hash(before), hash(after), before.length, after.length, tmp, bak);
  appendJournal(db, opId, 'INTENT', payload);
  appendEvent(db, 'tool.call.started', { opId, path: 'target.txt' });
  db.exec('COMMIT');
  maybeStop(fault, 'after-intent');

  writeFileSync(tmp, after, { flag: 'wx' });
  maybeStop(fault, 'after-temp');
  renameSync(target, bak);
  maybeStop(fault, 'after-rename');
  renameSync(tmp, target);
  unlinkSync(bak);
  db.exec('BEGIN IMMEDIATE');
  appendJournal(db, opId, 'COMMITTED', { path: 'target.txt', afterHash: hash(after) });
  db.prepare('UPDATE checkpoint SET status = ? WHERE id = ?').run('committed', checkpointId);
  appendEvent(db, 'tool.call.completed', { opId, path: 'target.txt' });
  db.exec('COMMIT');
  db.close();
}

function reconcile(root) {
  const db = openDatabase(root);
  const open = db.prepare("SELECT * FROM op_journal WHERE phase = 'INTENT' AND op_id NOT IN (SELECT op_id FROM op_journal WHERE phase IN ('COMMITTED','ABORTED','ROLLED_BACK','CONFLICT','UNRECOVERABLE'))").all();
  if (open.length !== 1) die(`expected one open intent, got ${open.length}`);
  const opId = open[0].op_id;
  const entry = db.prepare('SELECT * FROM checkpoint_entry WHERE checkpoint_id = (SELECT id FROM checkpoint WHERE op_id = ?)').get(opId);
  const target = join(root, 'project', 'target.txt');
  const tmp = entry.tmp_name;
  const bak = entry.bak_name;
  const current = existsSync(target) ? readFileSync(target) : null;
  let result = 'not_applied';
  if (!current || hash(current) !== entry.before_hash) {
    if (existsSync(bak) && hash(readFileSync(bak)) === entry.before_hash) {
      if (existsSync(target)) unlinkSync(target);
      renameSync(bak, target);
      result = 'rolled_back';
    } else if (current && hash(current) === entry.after_hash) {
      writeFileSync(target, before, { flag: 'w' });
      result = 'rolled_back';
    } else {
      result = 'conflict';
    }
  }
  if (existsSync(tmp)) unlinkSync(tmp);
  if (existsSync(bak)) unlinkSync(bak);
  db.exec('BEGIN IMMEDIATE');
  const terminal = result === 'conflict' ? 'CONFLICT' : result === 'rolled_back' ? 'ROLLED_BACK' : 'ABORTED';
  appendJournal(db, opId, terminal, { reconciled: result, path: 'target.txt' });
  appendJournal(db, opId, 'RECONCILE_SUMMARY', { reconciled: result, path: 'target.txt' });
  db.prepare('UPDATE checkpoint SET status = ? WHERE op_id = ?').run(result === 'conflict' ? 'conflict' : 'aborted', opId);
  appendEvent(db, 'tool.call.reconciled', { opId, reconciled: result });
  db.exec('COMMIT');
  const integrity = db.prepare('PRAGMA integrity_check').get().integrity_check;
  const journal = db.prepare('SELECT phase FROM op_journal WHERE op_id = ? ORDER BY seq').all(opId).map((row) => row.phase);
  const events = db.prepare('SELECT topic FROM event_outbox ORDER BY seq').all().map((row) => row.topic);
  db.close();
  const tree = readdirSync(join(root, 'project')).sort();
  return { result, integrity, journal, events, restoredByteForByte: readFileSync(target).equals(before), treeIsExact: tree.length === 1 && tree[0] === 'target.txt', tree, pragmas: { journalMode: 'wal', synchronous: 2 }, tempExists: existsSync(tmp), backupExists: existsSync(bak) };
}

function runParent() {
  const cases = [];
  for (const fault of faults) {
    for (let repetition = 1; repetition <= repetitions; repetition += 1) {
      const root = mkdtempSync(join(tmpdir(), 'argon-f04-'));
      mkdirSync(join(root, 'project'), { recursive: true });
      writeFileSync(join(root, 'project', 'target.txt'), before);
      const run = spawnSync(process.execPath, [script, '--child', '--root', root, '--fault', fault], { encoding: 'utf8' });
      const reconciliation = reconcile(root);
      cases.push({ fault, repetition, childExit: run.status, ...reconciliation });
      rmSync(root, { recursive: true, force: true });
    }
  }
  const allJournalTerminal = cases.every((item) => ['ABORTED', 'ROLLED_BACK', 'CONFLICT', 'UNRECOVERABLE'].includes(item.journal.at(-2)) && item.journal.at(-1) === 'RECONCILE_SUMMARY');
  const allOutboxReconciled = cases.every((item) => item.events.includes('tool.call.reconciled'));
  const allPragmasVerified = cases.every((item) => item.pragmas.journalMode === 'wal' && item.pragmas.synchronous === 2);
  const allTreesExact = cases.every((item) => item.treeIsExact);
  const allPass = cases.every((item) => item.childExit === 17 && item.result !== 'conflict' && item.integrity === 'ok' && item.restoredByteForByte && item.treeIsExact && allPragmasVerified && !item.tempExists && !item.backupExists) && allJournalTerminal && allOutboxReconciled && allTreesExact;
  console.log(JSON.stringify({ schema: 'argon.f0-04.v2', driver: 'node:sqlite/DatabaseSync', wal: true, synchronous: 'FULL', faults, repetitions, cases: cases.length, allPass, restoredByteForByte: cases.every((item) => item.restoredByteForByte), allTreesExact, allJournalTerminal, allOutboxReconciled, allPragmasVerified, allIntegrityChecksOk: cases.every((item) => item.integrity === 'ok'), cases }));
  if (!allPass) process.exitCode = 1;
}

const args = new Map();
for (let index = 2; index < process.argv.length;) {
  const key = process.argv[index];
  if (key === '--child') { args.set(key, true); index += 1; continue; }
  args.set(key, process.argv[index + 1]);
  index += 2;
}
if (args.has('--child')) child(args.get('--root'), args.get('--fault'));
else runParent();
