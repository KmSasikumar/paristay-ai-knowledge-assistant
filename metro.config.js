// Metro config: stub out the optional native canvas dependency that
// pdfjs-dist references (it is only used for rendering, never for the text
// extraction this app uses). Without the stub, Metro fails to resolve it.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  '@napi-rs/canvas': path.resolve(__dirname, 'stubs/empty.js'),
};

// The app sources use NodeNext-style `.js` import extensions
// (required by tsc + the standalone MCP server build), but Metro only
// resolves the literal extension — `../core/agent.js` must map to the
// `agent.ts` source. Rewrite relative `.js` imports to `.ts`/`.tsx` and
// fall back to the default resolver when no such file exists.
// (context.resolveRequest is Metro's default resolver.)
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('.') && moduleName.endsWith('.js')) {
    for (const ext of ['.ts', '.tsx']) {
      try {
        return context.resolveRequest(
          context,
          moduleName.slice(0, -3) + ext,
          platform,
        );
      } catch {
        // No such .ts/.tsx file — try the next extension / fall through.
      }
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
