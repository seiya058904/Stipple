import { patterns, sortedColors, technique } from './presets.js';

const trianglePosition = `
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);`;

const vertex = `#version 300 es
void main() {${trianglePosition}
}`;

const effect = id => `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D source, matrix;
uniform vec2 size;
uniform vec3 colors[4];
uniform int count, patternSize;
const int technique = ${id};
uniform float block, contrast, threshold, character;
out vec4 color;

float toneOf(vec3 rgb) {
    float value = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    return clamp((value - threshold) * contrast + 0.5, 0.0, 1.0);
}

float rankAt(ivec2 cell) {
    return (texelFetch(matrix, cell & (patternSize - 1), 0).r * 255.0 + 0.5)
        / float(patternSize * patternSize);
}

vec3 ramp(float tone) {
    float index = clamp(tone, 0.0, 1.0) * float(count - 1);
    int lower = int(index);
    return mix(colors[lower], colors[min(lower + 1, count - 1)], fract(index));
}

// Clip the feather interval, not coverage. An empty plate must leave
// untouched paper even when a screen threshold lies close to zero.
float coverageAt(float rank, float feather, float coverage) {
    return smoothstep(max(0.0, rank - feather), min(1.0, rank + feather), coverage);
}

vec3 printInks(vec3 rgb, float tone, ivec2 cell, vec2 uv) {
    // The warm plate is sampled a fraction of a screen out of register.
    vec3 shifted = texture(source, uv + vec2(0.8, -0.55) * block / size).rgb;
    float coolInk = clamp(1.28 * (1.0 - tone) - 0.94 * (rgb.r - rgb.b) - 0.12, 0.0, 1.0);
    float warmth = shifted.r - shifted.b;
    float warmTone = toneOf(shifted);
    float warmInk = clamp(0.98 * (1.0 - warmTone) + warmth * (1.05 - 0.55 * warmTone) - 0.13, 0.0, 1.0);
    // Feather only the transition around each threshold to retain small features.
    float blue = coverageAt(rankAt(cell), 0.075, coolInk);
    float red = coverageAt(rankAt(ivec2(cell.x + cell.y + 3, cell.y - cell.x)), 0.075, warmInk);
    vec3 paper = colors[count - 1];
    vec3 cool = count == 4 ? colors[1] : colors[0];
    vec3 warm = count > 2 ? colors[count - 2] : mix(paper, cool, 0.52);
    return mix(mix(paper, cool, blue), mix(warm, colors[0], blue), red);
}

// Integer coordinates keep the paper fixed through playback, seeking and resizing.
float tooth(ivec2 cell) {
    uint h = uint(cell.x) * 0x9e3779b9u + uint(cell.y) * 0x85ebca6bu;
    h = (h ^ (h >> 16)) * 0x7feb352du;
    return float(h ^ (h >> 15)) / 4294967296.0;
}

vec3 risograph(vec3 rgb, float tone, vec2 uv, ivec2 cell) {
    // Separate complementary dyes. The rose drum trails the teal drum.
    vec3 offset = texture(source, uv + vec2(-3.3, 1.7) * character * block / size).rgb;
    float cyan = 1.10 * (1.0 - tone) + (rgb.g - rgb.r) * 1.25;
    float rose = 0.88 * (1.0 - toneOf(offset)) + (offset.r - offset.g) * 1.32;
    float fibers = tooth(cell) - 0.5;
    float a = coverageAt(rankAt(cell) - fibers * 0.27, 0.19, cyan);
    float b = coverageAt(rankAt(ivec2(-cell.y, cell.x) + 7) + fibers * 0.23, 0.19, rose);
    vec3 paper = colors[count - 1];
    vec3 first = count == 4 ? colors[1] : mix(paper, colors[0], 0.81);
    vec3 second = count >= 3 ? colors[count - 2] : mix(paper, colors[0], 0.54);
    return mix(mix(paper, first, a), mix(second, colors[0], a), b);
}

vec3 mezzotint(float tone, ivec2 cell) {
    // Burnishing opens clusters of pits in a dark plate, then polishes the highlights.
    float pits = 0.54 * tooth(cell) + 0.30 * rankAt(cell) + 0.16 * tooth(cell / 3);
    float light = mix(tone, smoothstep(0.0, 1.0, tone), 0.36);
    float opening = smoothstep(pits - 0.16, pits + 0.16, light);
    float grain = 4.0 * light * (1.0 - light);
    return ramp(mix(light, opening, 0.95 * character * grain) + (pits - 0.5) * 0.16 * character);
}

vec3 woodcut(float tone, vec2 uv, ivec2 cell) {
    // Key block: strong contours are cut away on the darker side of each edge.
    vec2 d = 1.5 * block / size;
    float east = toneOf(texture(source, uv + vec2(d.x, 0)).rgb);
    float west = toneOf(texture(source, uv - vec2(d.x, 0)).rgb);
    float south = toneOf(texture(source, uv + vec2(0, d.y)).rgb);
    float north = toneOf(texture(source, uv - vec2(0, d.y)).rgb);
    float edge = smoothstep(0.10, 0.42, length(vec2(east - west, south - north)));
    float around = 0.25 * (east + west + south + north);
    float darker = smoothstep(0.0, 0.07, around - tone);
    // One wavering gouge field carries the tone; its white cuts widen into the lights.
    vec2 p = vec2(cell);
    float warp = sin(p.x * 0.043 + p.y * 0.025) + 0.6 * sin(p.y * 0.081 - p.x * 0.012);
    float run = (p.y + 0.55 * p.x + warp * 1.9) / 5.6;
    float cut = abs(fract(run) * 2.0 - 1.0);
    // Broken cuts: each strip drifts in width along its length, like a slipping tool.
    ivec2 strip = ivec2(floor(p.x / 29.0), floor(run));
    float burr = character * (0.14 * (tooth(cell) - 0.5) + 0.46 * (tooth(strip) - 0.5));
    // Sharpen the block so thin bright members survive a dark ground.
    float sharp = clamp(tone + 1.1 * (tone - around), 0.0, 1.0);
    float relief = mix(sharp, smoothstep(0.10, 0.88, sharp), 0.74);
    float lit = relief + burr * 4.0 * relief * (1.0 - relief);
    float paper = smoothstep(cut - 0.10, cut + 0.10, lit);
    return ramp(paper * (1.0 - 0.94 * edge * darker));
}
void main() {
    ivec2 cell = ivec2(gl_FragCoord.xy);
    vec2 start = vec2(cell) * block;
    vec2 span = min(vec2(block), size - start);
    vec2 uv = (start + span * 0.5) / size;
    vec3 rgb;
    // Linear sampling at the cell center integrates a 2x2 footprint in one fetch.
    if (block <= 2.0) {
        rgb = texture(source, uv).rgb;
    } else {
        vec2 d = span * 0.25 / size;
        rgb = (texture(source, uv + d).rgb + texture(source, uv - d).rgb
            + texture(source, uv + vec2(d.x, -d.y)).rgb + texture(source, uv + vec2(-d.x, d.y)).rgb) * 0.25;
    }
    float tone = toneOf(rgb);
    vec3 ink;
    if (technique == ${technique.vermilion}) {
        ink = printInks(rgb, tone, cell, uv);
    } else if (technique == ${technique.risograph}) {
        ink = risograph(rgb, tone, uv, cell);
    } else if (technique == ${technique.mezzotint}) {
        ink = mezzotint(tone, cell);
    } else if (technique == ${technique.woodcut}) {
        ink = woodcut(tone, uv, cell);
    } else {
        float rank = rankAt(cell);
        if (technique == ${technique.silver}) {
            float density = mix(tone, smoothstep(0.0, 1.0, tone), 0.38);
            float grain = (rank - 0.5) * (0.044 + 0.17 * sqrt(max(0.0, tone * (1.0 - tone))));
            ink = ramp(density + grain);
        } else if (technique == ${technique.blueprint}) {
            // A cyanotype prints shadows as deep Prussian and clears highlights to paper.
            // Detail edges flare pale, like the reserved line of a drawn plan.
            float light = clamp(tone + (rgb.r - rgb.b) * 0.10, 0.0, 1.0);
            float edge = length(vec2(dFdx(light), dFdy(light)));
            float print = mix(light, smoothstep(0.0, 1.0, light), 0.42);
            ink = ramp(print + (rank - 0.5) * 0.10 + 0.14 * smoothstep(0.05, 0.30, edge));
        } else if (technique == ${technique.drypoint}) {
            // Cross the primary burin strokes only in shadow. Both screens are film-locked.
            vec2 p = gl_FragCoord.xy;
            float primary = abs(fract((p.x + p.y * 0.57) / 4.5 + tone * 0.48) * 2.0 - 1.0);
            float cross = abs(fract((p.x * 0.31 - p.y) / 6.5) * 2.0 - 1.0);
            float shade = 1.0 - tone;
            float burr = (rank - 0.5) * 0.13;
            float lines = max(1.0 - smoothstep(-0.11, 0.11, primary - shade * 0.92 + burr),
                1.0 - smoothstep(-0.09, 0.09, cross - max(0.0, shade - 0.5) * 1.8 + burr));
            lines *= smoothstep(0.02, 0.14, shade);
            ink = ramp((1.0 - lines) * (0.58 + 0.42 * tone));
        } else if (technique == ${technique.lcd}) {
            int index = int(floor(tone * float(count - 1) + 1.0 - rank));
            ink = colors[index];
        } else {
            ink = ramp(tone);
        }
    }
    color = vec4(ink, 1.0);
}`;

const outputVertex = `#version 300 es
uniform sampler2D processed;
uniform vec2 size, displaySize;
uniform int block, level;
flat out vec2 grid, scale, footprint;

void main() {${trianglePosition}
    grid = vec2(textureSize(processed, level));
    scale = grid / vec2(textureSize(processed, 0)) / float(block);
    footprint = size / displaySize * scale;
}`;

const output = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D source, processed;
uniform vec2 size, displaySize;
uniform int block, level;
uniform float split;
flat in vec2 grid, scale, footprint;
out vec4 color;

// Integrate the strictly rectangular ink cells over the area of a display pixel.
// A subpixel box intersects at most two texels per axis at the chosen mip level.
vec3 boxSample(vec2 center, vec2 footprint, vec2 grid) {
    vec2 boundary = floor(center + 0.5);
    vec2 coverage = clamp((center - boundary) / footprint + 0.5, 0.0, 1.0);
    vec2 uv = (boundary + coverage - 0.5) / grid;
    return textureLod(processed, uv, float(level)).rgb;
}

// Combine adjacent cell contributions into a single bilinear fetch. Four pairs
// cover any interval up to seven cells, including fractional edge cells.
vec2 pairedTap(float start, float end, float cell) {
    float first = clamp(min(end, cell + 1.0) - max(start, cell), 0.0, 1.0);
    float second = clamp(min(end, cell + 2.0) - max(start, cell + 1.0), 0.0, 1.0);
    float weight = first + second;
    return vec2(cell + 0.5 + second / max(weight, 0.00001), weight);
}

vec3 wideBox(vec2 center, vec2 footprint, vec2 grid) {
    vec2 start = center - footprint * 0.5;
    vec2 end = center + footprint * 0.5;
    vec2 origin = floor(start);
    // The common 2–3 cell footprint spans at most four cells per axis.
    if (max(footprint.x, footprint.y) <= 3.0) {
        vec2 a = pairedTap(start.x, end.x, origin.x);
        vec2 b = pairedTap(start.x, end.x, origin.x + 2.0);
        vec2 c = pairedTap(start.y, end.y, origin.y);
        vec2 d = pairedTap(start.y, end.y, origin.y + 2.0);
        return (textureLod(processed, vec2(a.x, c.x) / grid, float(level)).rgb * (a.y * c.y)
            + textureLod(processed, vec2(b.x, c.x) / grid, float(level)).rgb * (b.y * c.y)
            + textureLod(processed, vec2(a.x, d.x) / grid, float(level)).rgb * (a.y * d.y)
            + textureLod(processed, vec2(b.x, d.x) / grid, float(level)).rgb * (b.y * d.y))
            / (footprint.x * footprint.y);
    }
    vec3 ink = vec3(0.0);
    for (int y = 0; y < 4; ++y) {
        vec2 v = pairedTap(start.y, end.y, origin.y + float(y * 2));
        if (v.y == 0.0) break;
        for (int x = 0; x < 4; ++x) {
            vec2 u = pairedTap(start.x, end.x, origin.x + float(x * 2));
            if (u.y == 0.0) break;
            ink += textureLod(processed, vec2(u.x, v.x) / grid, float(level)).rgb * (u.y * v.y);
        }
    }
    return ink / (footprint.x * footprint.y);
}

void main() {
    vec2 position = vec2(gl_FragCoord.x, displaySize.y - gl_FragCoord.y);
    vec2 uv = position / displaySize;
    if (uv.x < split) {
        color = vec4(texture(source, uv).rgb, 1.0);
    } else if (all(equal(size, displaySize))) {
        color = texelFetch(processed, ivec2(position) / block, 0);
    } else {
        vec2 center = (uv * size) * scale;
        vec3 ink;
        float extent = max(footprint.x, footprint.y);
        if (extent > 2.0) {
            ink = wideBox(center, footprint, grid);
        } else if (extent <= 1.0) {
            ink = boxSample(center, footprint, grid);
        } else {
            vec2 d = footprint * 0.25;
            vec2 halfBox = footprint * 0.5;
            ink = 0.25 * (boxSample(center + d, halfBox, grid) + boxSample(center - d, halfBox, grid)
                + boxSample(center + vec2(d.x, -d.y), halfBox, grid) + boxSample(center + vec2(-d.x, d.y), halfBox, grid));
        }
        color = vec4(ink, 1.0);
    }
}`;

const nativeOutput = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D processed;
uniform vec2 size;
uniform int block;
out vec4 color;

void main() {
    vec2 position = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
    color = texelFetch(processed, ivec2(position) / block, 0);
}`;

const sourceSample = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 sampleSize, sourceSize;
out vec4 color;

void main() {
    vec2 uv = gl_FragCoord.xy / sampleSize;
    vec2 stepSize = max(vec2(0), 1.0 / sampleSize - 1.0 / sourceSize) / 3.0;
    vec3 rgb = vec3(0);
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            rgb += texture(source, uv + vec2(x, y) * stepSize).rgb;
        }
    }
    color = vec4(rgb / 9.0, 1.0);
}`;

function program(gl, fragment, names, vertexShader = vertex) {
    const shaders = [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
    });
    const handle = gl.createProgram();
    shaders.forEach(shader => gl.attachShader(handle, shader));
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
        const message = [gl.getProgramInfoLog(handle), ...shaders.map(shader => gl.getShaderInfoLog(shader))].filter(Boolean).join('\n');
        shaders.forEach(shader => gl.deleteShader(shader));
        gl.deleteProgram(handle);
        throw new Error(message || 'The print renderer could not start on this device.');
    }
    shaders.forEach(shader => gl.deleteShader(shader));
    return { handle, uniforms: Object.fromEntries(names.map(name => [name, gl.getUniformLocation(handle, name)])) };
}

function outputPass(gl, native) {
    const pass = native ? program(gl, nativeOutput, ['processed', 'size', 'block'])
        : program(gl, output, ['source', 'processed', 'size', 'displaySize', 'block', 'level', 'split'], outputVertex);
    gl.useProgram(pass.handle);
    gl.uniform1i(pass.uniforms.processed, 2);
    if (!native) gl.uniform1i(pass.uniforms.source, 0);
    return { ...pass, state: {} };
}

function texture(gl, unit, filter) {
    const handle = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return handle;
}

export class Renderer {
    constructor(canvas) {
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
        if (!gl) throw new Error('Stipple needs WebGL 2. Enable hardware acceleration or try another browser.');
        this.gl = gl;
        this.canvas = canvas;
        this.maxSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
        this.effects = new Map();
        this.source = texture(gl, 0, gl.LINEAR);
        this.matrices = patterns.map(({ size, ranks }) => {
            const handle = texture(gl, 1, gl.NEAREST);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, ranks);
            return handle;
        });
        this.grids = [];
        this.buffer = gl.createFramebuffer();
        this.clear();
    }

    resize(width, height) {
        if (width === this.width && height === this.height) return;
        if (Math.max(width, height) > this.maxSize) throw new Error(`This device supports frames up to ${this.maxSize} pixels per side.`);
        const gl = this.gl;
        this.releaseGrids();
        this.width = width;
        this.height = height;
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }

    clear() {
        this.resize(1, 1);
        this.canvas.width = this.canvas.height = 1;
        if (this.gridWidth !== 1 || this.gridHeight !== 1) this.resizeGrid(1, 1);
        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    }

    releaseGrids() {
        for (const grid of this.grids) this.gl.deleteTexture(grid.texture);
        this.grids.length = 0;
        this.gridWidth = this.gridHeight = 0;
    }

    resizeGrid(width, height) {
        const gl = this.gl;
        // Keep the common 1/2/4 px plates until source dimensions change. The two
        // smaller grids together cost at most 10 MiB at UHD, before mips.
        const cached = this.grids.find(grid => grid.width === width && grid.height === height);
        const reusable = this.width * this.height <= 3840 * 2160
            && [1, 2, 4].some(n => width === Math.ceil(this.width / n) && height === Math.ceil(this.height / n));
        if (!reusable || this.grids[0]?.temporary) this.releaseGrids();
        if (cached && reusable) {
            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, cached.texture);
            this.grid = cached;
        } else {
            const grid = { width, height, texture: texture(gl, 2, gl.LINEAR), mipLimit: 0, temporary: !reusable };
            this.grids.push(grid);
            this.grid = grid;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
        // Attach allocated storage. Some mobile drivers lose the attachment when its size changes.
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.grid.texture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            const retry = this.grids.length > 1;
            this.releaseGrids();
            if (retry) return this.resizeGrid(width, height);
            throw new Error('The graphics processor could not allocate the print preview.');
        }
        this.gridWidth = width;
        this.gridHeight = height;
        this.validMipLevel = 0;
    }

    upload(frame) {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, frame);
    }

    // Let the shader compiler discard unrelated ink math. Export compiles
    // exactly one process, while preview reuses the programs already visited.
    effectFor(id) {
        if (!this.effects.has(id)) {
            if (!Object.values(technique).includes(id)) throw new Error('Unknown print process.');
            const gl = this.gl;
            const pass = program(gl, effect(id), ['source', 'matrix', 'size', 'colors[0]', 'count',
                'patternSize', 'block', 'contrast', 'threshold', 'character']);
            gl.useProgram(pass.handle);
            gl.uniform1i(pass.uniforms.source, 0);
            gl.uniform1i(pass.uniforms.matrix, 1);
            this.effects.set(id, { ...pass, state: {} });
        }
        return this.effects.get(id);
    }

    process(settings) {
        const gl = this.gl;
        const { pixel, contrast, threshold, pattern, colors } = settings;
        const { handle, uniforms: u, state } = this.effectFor(settings.process);
        const width = Math.ceil(this.width / pixel);
        const height = Math.ceil(this.height / pixel);
        if (width !== this.gridWidth || height !== this.gridHeight) {
            this.resizeGrid(width, height);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
        gl.viewport(0, 0, width, height);
        gl.useProgram(handle);
        if (pattern !== this.boundPattern) {
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.matrices[pattern]);
            this.boundPattern = pattern;
        }
        if (pattern !== state.pattern) {
            gl.uniform1i(u.patternSize, patterns[pattern].size);
            state.pattern = pattern;
        }
        if (this.width !== state.width || this.height !== state.height) {
            gl.uniform2f(u.size, this.width, this.height);
            state.width = this.width;
            state.height = this.height;
        }
        if (pixel !== state.pixel) {
            gl.uniform1f(u.block, pixel);
            state.pixel = pixel;
        }
        if (contrast !== state.contrast) {
            gl.uniform1f(u.contrast, contrast);
            state.contrast = contrast;
        }
        if (threshold !== state.threshold) {
            gl.uniform1f(u.threshold, threshold);
            state.threshold = threshold;
        }
        if (settings.character != null && settings.character !== state.character) {
            gl.uniform1f(u.character, settings.character / 100);
            state.character = settings.character;
        }
        // The palette can be edited in place while a movie is playing.
        if (!state.palette || colors.length !== state.palette.length || colors.some((color, i) => color !== state.palette[i])) {
            if (colors.length !== state.palette?.length) gl.uniform1i(u.count, colors.length);
            gl.uniform3fv(u['colors[0]'], sortedColors(colors).flat().map(channel => channel / 255));
            state.palette = colors.slice();
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.pixel = pixel;
        this.validMipLevel = 0;
    }

    present(split = 0, displayWidth = this.width, displayHeight = this.height) {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        displayWidth = Math.max(1, Math.min(this.width, Math.round(displayWidth)));
        displayHeight = Math.max(1, Math.min(this.height, Math.round(displayHeight)));
        if (this.canvas.width !== displayWidth) this.canvas.width = displayWidth;
        if (this.canvas.height !== displayHeight) this.canvas.height = displayHeight;
        gl.viewport(0, 0, displayWidth, displayHeight);
        const native = split === 0 && displayWidth === this.width && displayHeight === this.height;
        const footprint = Math.max(this.width / displayWidth, this.height / displayHeight) / this.pixel;
        const level = split < 1 ? Math.max(0, Math.ceil(Math.log2(footprint / 7))) : 0;
        if (level > this.validMipLevel) {
            gl.activeTexture(gl.TEXTURE2);
            if (level !== this.grid.mipLimit) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, level);
            gl.generateMipmap(gl.TEXTURE_2D);
            if (!this.grid.mipLimit) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
            this.grid.mipLimit = level;
            this.validMipLevel = level;
        }
        // Export uses the native program and does not compile the preview filters.
        const { handle, uniforms: u, state } = native ? (this.native ??= outputPass(gl, true))
            : (this.output ??= outputPass(gl, false));
        gl.useProgram(handle);
        if (this.width !== state.width || this.height !== state.height) {
            gl.uniform2f(u.size, this.width, this.height);
            state.width = this.width;
            state.height = this.height;
        }
        if (this.pixel !== state.pixel) {
            gl.uniform1i(u.block, this.pixel);
            state.pixel = this.pixel;
        }
        if (!native) {
            if (displayWidth !== state.displayWidth || displayHeight !== state.displayHeight) {
                gl.uniform2f(u.displaySize, displayWidth, displayHeight);
                state.displayWidth = displayWidth;
                state.displayHeight = displayHeight;
            }
            if (level !== state.level) {
                gl.uniform1i(u.level, level);
                state.level = level;
            }
            if (split !== state.split) {
                gl.uniform1f(u.split, split);
                state.split = split;
            }
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    sampleSource(maxSize) {
        const gl = this.gl;
        if (!this.sample) {
            this.sample = {
                ...program(gl, sourceSample, ['source', 'sampleSize', 'sourceSize']),
                texture: texture(gl, 3, gl.NEAREST),
                framebuffer: gl.createFramebuffer(),
                capacity: 0,
            };
        }
        const { handle, uniforms: u, framebuffer } = this.sample;
        const scale = maxSize / Math.max(this.width, this.height);
        const width = Math.max(1, Math.round(this.width * scale));
        const height = Math.max(1, Math.round(this.height * scale));
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        try {
            if (this.sample.capacity < maxSize) {
                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_2D, this.sample.texture);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, maxSize, maxSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sample.texture, 0);
                if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
                    throw new Error('The frame could not be sampled.');
                }
                this.sample.capacity = maxSize;
            }
            gl.viewport(0, 0, width, height);
            gl.useProgram(handle);
            gl.uniform1i(u.source, 0);
            gl.uniform2f(u.sampleSize, width, height);
            gl.uniform2f(u.sourceSize, this.width, this.height);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            const pixels = new Uint8Array(width * height * 4);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            return pixels;
        } finally {
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
    }

    dispose() {
        const gl = this.gl;
        if (this.sample) {
            gl.deleteTexture(this.sample.texture);
            gl.deleteFramebuffer(this.sample.framebuffer);
            gl.deleteProgram(this.sample.handle);
        }
        this.releaseGrids();
        for (const handle of [this.source, ...this.matrices]) gl.deleteTexture(handle);
        gl.deleteFramebuffer(this.buffer);
        for (const pass of this.effects.values()) gl.deleteProgram(pass.handle);
        if (this.output) gl.deleteProgram(this.output.handle);
        if (this.native) gl.deleteProgram(this.native.handle);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}
