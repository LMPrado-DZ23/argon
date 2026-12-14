import Database from "better-sqlite3";

const [databasePath] = process.argv.slice(2);
const database = new Database(databasePath);
database.pragma("journal_mode = WAL");
database.pragma("foreign_keys = ON");
database.exec("CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL)");
const insert = database.prepare("INSERT INTO events(kind, payload) VALUES (?, ?)");
const transaction = database.transaction(() => insert.run("checkpoint", JSON.stringify({ durable: true })));
transaction();
const row = database.prepare("SELECT kind, payload FROM events ORDER BY id DESC LIMIT 1").get();
database.close();

const reopened = new Database(databasePath, { readonly: true });
const persisted = reopened.prepare("SELECT kind, payload FROM events ORDER BY id DESC LIMIT 1").get();
reopened.close();
const result = JSON.stringify({ databaseApi: "better-sqlite3", journal: "WAL", transaction: "better-sqlite3.transaction", row, persisted, durable: JSON.stringify(row) === JSON.stringify(persisted) });
// Flush the protocol payload before closing the utility IPC channel. Immediate
// process.exit(0) can report a successful child with an empty stdout payload.
process.stdout.write(`${result}\n`, () => process.exit(0));
