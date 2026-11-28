import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import webpack from 'webpack';

const root = resolve(import.meta.dirname, '..');
const files = ['license.txt', 'node_modules/mediabunny/LICENSE',
    'stipple/index.html', 'stipple/style.css', 'stipple/demo.mp4', 'stipple/demo.webp', 'stipple/proofs.webp',
    'stipple/sample-frame.webp',
    'stipple/dm-sans.woff2', 'stipple/dm-sans-license.txt',
    'stipple/instrument-serif.woff2', 'stipple/instrument-serif-license.txt'];

export default {
    mode: 'production',
    entry: resolve(root, 'stipple/main.js'),
    output: {
        path: resolve(root, 'dist'),
        filename: 'stipple.js',
        chunkFilename: 'media.[contenthash].js',
        clean: true,
    },
    plugins: [{
        apply(compiler) {
            compiler.hooks.thisCompilation.tap('StippleStaticFiles', compilation => {
                compilation.hooks.processAssets.tap(
                    { name: 'StippleStaticFiles', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL },
                    () => {
                        for (const file of files) {
                            const name = file.startsWith('node_modules') ? 'mediabunny-license.txt' : file.split('/').pop();
                            compilation.fileDependencies.add(resolve(root, file));
                            compilation.emitAsset(name, new webpack.sources.RawSource(readFileSync(resolve(root, file))));
                        }
                    }
                );
            });
        },
    }],
    performance: { hints: false },
};
