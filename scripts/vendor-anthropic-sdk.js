/**
 * Builds src/main/webapp/js/vendor/anthropic-sdk.js: the official Anthropic TypeScript SDK as
 * one ES module for the browser, served from Electrisim itself.
 *
 * Why: the AI features (AI Agent, cable / transformer datasheet import) send each user's own
 * API key from the browser. Loading the SDK from a CDN at run time would let whoever controls
 * that CDN read every key; a file in this repository is reviewed and pinned like the rest of
 * the code.
 *
 * Usage (versions are pinned on purpose; bump both together and review the diff):
 *   mkdir sdk-build && cd sdk-build && npm init -y
 *   npm install @anthropic-ai/sdk@1.17.0 esbuild@0.25
 *   node <repo>/scripts/vendor-anthropic-sdk.js --modules <path to sdk-build>
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

const SDK_VERSION = '1.17.0';
const OUT = path.join(__dirname, '..', 'src', 'main', 'webapp', 'js', 'vendor', 'anthropic-sdk.js');

const arg = process.argv.indexOf('--modules');
const modulesDir = path.resolve(arg > 0 ? process.argv[arg + 1] : process.cwd());
const req = createRequire(path.join(modulesDir, 'package.json'));
const esbuild = req('esbuild');
const sdkPkgPath = path.join(modulesDir, 'node_modules', '@anthropic-ai', 'sdk', 'package.json');
const sdkPkg = JSON.parse(fs.readFileSync(sdkPkgPath, 'utf8'));
if (sdkPkg.version !== SDK_VERSION) {
    console.error(`Expected @anthropic-ai/sdk ${SDK_VERSION}, found ${sdkPkg.version}.`);
    process.exit(1);
}

// Node built-ins only appear on server paths (credential files, local tools) that a browser
// with an explicit apiKey never runs; they become empty modules.
const noNodeBuiltins = {
    name: 'no-node-builtins',
    setup(build) {
        build.onResolve({ filter: /^(node:.*|fs|fs\/promises|path|crypto|os|child_process|worker_threads|readline|events)$/ }, a => ({ path: a.path, namespace: 'node-stub' }));
        build.onLoad({ filter: /.*/, namespace: 'node-stub' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
    },
};

(async () => {
    const result = await esbuild.build({
        stdin: {
            contents: "export { default } from '@anthropic-ai/sdk';\nexport * from '@anthropic-ai/sdk';\n",
            resolveDir: modulesDir,
            sourcefile: 'anthropic-sdk-entry.js',
            loader: 'js',
        },
        bundle: true,
        format: 'esm',
        platform: 'browser',
        target: 'es2020',
        minify: true,
        legalComments: 'eof',
        plugins: [noNodeBuiltins],
        banner: { js: `/* Anthropic TypeScript SDK ${SDK_VERSION} (Apache-2.0, https://github.com/anthropics/anthropic-sdk-typescript), bundled with its dependencies for the browser by scripts/vendor-anthropic-sdk.js. Do not edit; rebuild instead. */` },
        write: false,
        logLevel: 'warning',
    });
    const code = result.outputFiles[0].contents;
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, code);
    const sha = crypto.createHash('sha256').update(code).digest('hex');
    console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${(code.length / 1024).toFixed(0)} KB, sha256 ${sha}`);
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
