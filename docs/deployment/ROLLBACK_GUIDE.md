# Recovery procedure

1. Pause release triggers. Stop new submissions at the edge if consistency is uncertain. Record revision, migration state, deployment identifiers and queue counts privately.
2. Restore the last verified frontend and API revisions through provider rollback. Use the previous compatible AI image and approved private checkpoint. Restore the matching environment configuration. Confirm the browser origin, proxy path, token pairing and cookie settings.
3. Keep migrations forward-compatible. Never reset, drop or overwrite the database. If a schema change is incompatible, stop writers and review a forward repair against a separately restored copy before obtaining approval for data recovery.
4. Start one worker, observe expired lease reclamation, check for duplicate assignments and reconcile pending AI claims. Verify both readiness endpoints, sign-in, scoped lookup, tracking and logout with synthetic data before reopening.
5. Revert a faulty source change through a reviewed Git revert on a new branch. Preserve the existing main history. For credential exposure rotate keys and revoke sessions independently of a rollback.
