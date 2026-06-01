// Vitest mock for the `server-only` package.
// In tests (jsdom), importing server-only would throw. This mock silences it
// while still allowing the modules under test to load.
export {};
