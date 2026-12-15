const { spawn } = require("node:child_process");

const preload = `
  import { setServers } from "node:dns/promises";
  setServers(["1.1.1.1", "8.8.8.8"]);
`;
const encoded = Buffer.from(preload).toString("base64");
const dnsOption = `--import=data:text/javascript;base64,${encoded}`;

const child = spawn(
  process.execPath,
  [require.resolve("@nestjs/cli/bin/nest.js"), "start", "--watch"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, dnsOption].filter(Boolean).join(" "),
    },
  },
);

child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});

child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});