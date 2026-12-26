# Historical records and branch recovery

## Available in development

An owner can record historical sales, purchases, production, stock counts, expenses and report summaries. The branch journal retains original date, server entry time and actor. References must be unique within a type and branch, ignoring case. Text files supply up to 1,000 characters of editable summary. Original files are not retained. Use unique references for each period. Do not re-enter historical sales as current sales.

## Manual backup

Use the owner's branch backup over HTTPS or localhost. Finish syncing every device first. The server rechecks ownership. A new server read supplies that branch's recorded operations including history, quality decisions, production, sales and settings recorded as events. Each file contains a single branch. No unsynced transactions, login credentials, team memberships, platform subscription reviews or other branches are included. The password is required for recovery. Store a separate copy and verify that the download completed.

## Isolated recovery drill

Use Node 24 and the repository version that produced the backup. On a private machine with dependencies installed, run the following in Bash. The password is read without echo and piped through standard input. Use a new target path. The restored database contains plaintext business records and must stay in protected storage.

```bash
read -r -s -p 'Backup password ' backup_password
printf '%s' "$backup_password" | npm run recover -- branch.nvf recovered.sqlite
unset backup_password
```

The utility authenticates and decrypts the file, checks its schema and replays events. It creates a separate SQLite database with the site and ordered journal and checks integrity. Existing files are refused. Compare branch, event counts, batch history and financial totals before any further action. This drill grants no access rights and cannot write to the production API. Live recovery requires a separate authorized procedure.

## Remaining before pilot

- Add private original report attachments and native workbook support. CSV preview and duplicate checks are available. Keep opening balances distinct from historical summaries.
- Implement scheduled encrypted backups of all required server data to an independent destination, with retention, last successful backup, failure alerts and recovery drills. Decide retention and cost before provisioning anything.
- Test device replacement, partial loss, corruption and branch-specific restore without exposing another tenant. Add authorized recovery after read-only verification and reconcile outstanding offline queues.

## Verification and bulk history

The owner can decrypt a branch file locally and replay its journal without uploading the file or overwriting anything. A match compares ordered IDs, actors, timestamps and commands against the loaded journal. Refresh and finish syncing before comparing. The check covers neither unsynced devices nor independent server backups.

CSV history preview accepts up to 100 rows and 65,536 input bytes. The server independently parses and validates the entire batch, checks branch ownership again at insertion and rejects stale journal positions. Each imported record is a normal archive event and survives encrypted export. A retry with duplicate references is rejected. Check history before trying again after a lost response.
