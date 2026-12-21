# Dependency Updates and Audits

- **Dependabot** (`.github/dependabot.yml`) opens weekly PRs for `npm` and `github-actions`, grouping `minor` and `patch` updates.
- **High-severity audit**: run `npm run audit:deps` (`npm audit --audit-level=high`).
- **Lockfile check**: run `npm run lockfile:check` (`npm ci --dry-run`) to detect lockfile drift.
- **Exceptions**: any temporary audit exception must record the advisory ID, reason, and expiration date in this document.
