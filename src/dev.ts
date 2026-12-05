// The app's bundler (Vite, webpack) replaces process.env.NODE_ENV in this package's code; without one there is no
// process, and the package counts as running in production
declare const process: { env: { NODE_ENV?: string } };

/** Whether the app runs in development, where the parts warn about misuse. */
export function isDev(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}
