import { DatabaseSync } from "node:sqlite";

const [databasePath] = process.argv.slice(2);
const database = new DatabaseSync(databasePath);
database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL)");
const insert = database.prepare("INSERT INTO events(kind, payload) VALUES (?, ?)");
database.exec("BEGIN IMMEDIATE");
insert.run("checkpoint", JSON.stringify({ durable: true }));
database.exec("COMMIT");
const row = database.prepare("SELECT kind, payload FROM events ORDER BY id DESC LIMIT 1").get();
database.close();

const reopened = new DatabaseSync(databasePath, { readOnly: true });
const persisted = reopened.prepare("SELECT kind, payload FROM events ORDER BY id DESC LIMIT 1").get();
reopened.close();
console.log(JSON.stringify({ databaseApi: "node:sqlite", journal: "WAL", transaction: "BEGIN IMMEDIATE/COMMIT", row, persisted, durable: JSON.stringify(row) === JSON.stringify(persisted) }));
process.exit(0);
