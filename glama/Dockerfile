# Glama server artefact — the ArrivaMail local stdio MCP proxy.
#
# Glama's directory check starts the server and reads its tools via
# introspection (initialize + tools/list). This image runs the proxy with
# NO secrets set: per the proxy's contract, initialize / ping / tools/list
# answer with the public evaluation tool set, and only tools/call requires
# a key — so introspection passes with zero credentials in the image.
#
# Contents of this directory are a publish-time snapshot of sdk/mcp-local/
# (the single source of truth). sha256 at snapshot time (2026-12-16):
#   index.mjs    bd56908639845633…
#   package.json f4725e903cca784b…
# If the hashes differ at publish time, re-copy from sdk/mcp-local/ first.
FROM node:22-slim
WORKDIR /app
COPY package.json index.mjs ./
ENV ARRIVAMAIL_BASE_URL=https://api.arrivamail.com
# stdio server: the entrypoint IS the MCP transport.
ENTRYPOINT ["node", "index.mjs"]
