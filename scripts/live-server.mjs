import { createServer } from "vite";
process.env.OVERHEAR_NEXUS = "1";
try {
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5182, strictPort: true, open: true },
  });
  await server.listen();
  server.printUrls();
  console.log(
    "Open Debrief, review the sharing notice, then select Generate draft. No automatic inference.",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
