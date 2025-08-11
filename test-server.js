#!/usr/bin/env node
/**
 * Test script to verify the MCP DICOM server starts correctly
 */

import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("Testing MCP DICOM Server...\n");

const serverPath = path.join(__dirname, "dist", "index.js");
const server = spawn("node", [serverPath], {
  stdio: ["pipe", "pipe", "pipe"],
  env: { ...process.env, LOG_LEVEL: "debug" },
});

// Send a list tools request
const listToolsRequest = {
  jsonrpc: "2.0",
  method: "tools/list",
  params: {},
  id: 1,
};

setTimeout(() => {
  console.log("Sending list tools request...");
  server.stdin.write(JSON.stringify(listToolsRequest) + "\n");
}, 1000);

server.stdout.on("data", (data) => {
  console.log("Server response:", data.toString());
});

server.stderr.on("data", (data) => {
  console.log("Server log:", data.toString());
});

server.on("close", (code) => {
  console.log(`Server process exited with code ${code}`);
});

// Clean shutdown after 5 seconds
setTimeout(() => {
  console.log("\nShutting down test...");
  server.kill("SIGINT");
  process.exit(0);
}, 5000);
