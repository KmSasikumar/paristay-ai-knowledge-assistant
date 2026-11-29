#!/bin/bash
# Node tests for the pure modules (core logic + PDF extraction + MCP server).
# Compiles src/core + src/lib/pdf.ts to build-test/ (gitignored), builds the
# MCP server, then runs node --test over both test suites.
set -e
cd "$(dirname "$0")/.."
npx tsc -p tsconfig.test.json
npm --prefix mcp-server run build
node --test tests/*.test.mjs mcp-server/tests/*.test.mjs
