# F0.4 SQLite proof

The probe runs `node:sqlite` inside an Electron `utilityProcess`, writes a checkpoint under a transaction, closes the database, reopens it read-only, and compares the persisted row. The generated database is local-only and ignored by the spike.
