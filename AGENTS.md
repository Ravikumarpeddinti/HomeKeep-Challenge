# HomeKeep project guidance

- Keep HomeKeep local-first. Do not add accounts, telemetry, remote storage, external services, or real household data.
- Prefer browser-native APIs and dependency-free code. The supported setup is a local static server and Node's built-in test runner.
- Keep data validation and date calculations in `src/core.js`; cover changes with `node --test` tests.
- Preserve keyboard access, visible focus, semantic labels, and responsive layouts.
- Update README and the evidence pack when behavior, setup, or verification changes.
- Use synthetic data only in examples and screenshots.
