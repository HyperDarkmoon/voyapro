/**
 * Next.js calls `register` once per server instance, before the app accepts
 * requests. Only the Node.js runtime can reach MongoDB, so Edge is skipped.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { registerNodeInstrumentation } = await import("./instrumentation-node");
  await registerNodeInstrumentation();
}
