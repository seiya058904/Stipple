import { patterns, sortedColors } from './presets.js';

const vertex = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const effect = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D source, matrix;
uniform vec2 size;
uniform vec3 colors[4];
uniform int count, patternSize, technique;
uniform float block, contrast, threshold;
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

vec3 printInks(vec3 rgb, float tone, ivec2 cell, vec2 uv) {
    // The warm plate is sampled a fraction of a screen out of register.
    vec3 shifted = texture(source, uv + vec2(0.8, -0.55) * block / size).rgb;
    float coolInk = clamp(1.28 * (1.0 - tone) - 0.94 * (rgb.r - rgb.b) - 0.12, 0.0, 1.0);
    float warmth = shifted.r - shifted.b;
    float warmTone = toneOf(shifted);
    float warmInk = clamp(0.98 * (1.0 - warmTone) + warmth * (1.05 - 0.55 * warmTone) - 0.13, 0.0, 1.0);
    float blue = step(rankAt(cell), coolInk);
    float red = step(rankAt(ivec2(cell.x + cell.y + 3, cell.y - cell.x)), warmInk);
    vec3 paper = colors[count - 1];
    vec3 cool = count == 4 ? colors[1] : colors[0];
    vec3 warm = count > 2 ? colors[count - 2] : mix(paper, cool, 0.52);
    return mix(mix(paper, cool, blue), mix(warm, colors[0], blue), red);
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
    float rank = rankAt(cell);
    vec3 ink;
    if (technique == 0) {
        ink = printInks(rgb, tone, cell, uv);
    } else if (technique == 1) {
        float density = mix(tone, smoothstep(0.0, 1.0, tone), 0.38);
        float grain = (rank - 0.5) * (0.044 + 0.17 * sqrt(max(0.0, tone * (1.0 - tone))));
        ink = ramp(density + grain);
    } else if (technique == 2) {
        // A contact negative leaves a pale silhouette on a Prussian ground.
        float exposure = 1.0 - clamp(tone + (rgb.b - rgb.r) * 0.18, 0.0, 1.0);
        float edge = max(abs(dFdx(exposure)), abs(dFdy(exposure)));
        float stain = mix(exposure * exposure, exposure, 0.38);
        ink = ramp(stain + (rank - 0.5) * 0.11 + min(edge * 1.6, 0.18));
    } else if (technique == 3) {
        // Cross the primary burin strokes only in shadow. Both screens are film-locked.
        vec2 p = gl_FragCoord.xy;
        float primary = abs(fract((p.x + p.y * 0.57) / 4.5 + tone * 0.48) * 2.0 - 1.0);
        float cross = abs(fract((p.x * 0.31 - p.y) / 6.5) * 2.0 - 1.0);
        float shade = 1.0 - tone;
        float burr = (rank - 0.5) * 0.13;
        float lines = max(1.0 - smoothstep(-0.11, 0.11, primary - shade * 0.92 + burr),
            1.0 - smoothstep(-0.09, 0.09, cross - max(0.0, shade - 0.5) * 1.8 + burr));
        ink = ramp((1.0 - lines) * (0.58 + 0.42 * tone));
    } else {
        int index = int(floor(tone * float(count - 1) + 1.0 - rank));
        ink = colors[index];
    }
    color = vec4(ink, 1.0);
}`;

const output = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D source, processed;
uniform vec2 size, displaySize;
uniform int block, level;
uniform float split;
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
    vec2 uv = vec2(gl_FragCoord.x, displaySize.y - gl_FragCoord.y) / displaySize;
    vec2 point = uv * size;
    if (uv.x < split) {
        color = vec4(texture(source, uv).rgb, 1.0);
    } else if (all(equal(size, displaySize))) {
        color = texelFetch(processed, ivec2(point) / block, 0);
    } else {
        vec2 grid = vec2(textureSize(processed, level));
        vec2 scale = grid / vec2(textureSize(processed, 0)) / float(block);
        vec2 center = point * scale;
        vec2 footprint = size / displaySize * scale;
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

function program(gl, fragment, names) {
    const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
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
        this.effect = program(gl, effect, ['source', 'matrix', 'size', 'colors[0]', 'count', 'patternSize', 'technique', 'block', 'contrast', 'threshold']);
        this.output = program(gl, output, ['source', 'processed', 'size', 'displaySize', 'block', 'level', 'split']);
        this.source = texture(gl, 0, gl.LINEAR);
        this.matrices = patterns.map(({ size, ranks }) => {
            const handle = texture(gl, 1, gl.NEAREST);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, ranks);
            return handle;
        });
        this.processed = texture(gl, 2, gl.LINEAR);
        this.buffer = gl.createFramebuffer();
        this.clear();
    }

    resize(width, height) {
        if (width === this.width && height === this.height) return;
        if (Math.max(width, height) > this.maxSize) throw new Error(`This device supports frames up to ${this.maxSize} pixels per side.`);
        const gl = this.gl;
        this.width = width;
        this.height = height;
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }

    clear() {
        this.resize(1, 1);
        this.canvas.width = this.canvas.height = 1;
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE2);
        // Redefining level zero alone leaves minification levels allocated.
        if (this.hasMips) {
            gl.deleteTexture(this.processed);
            this.processed = texture(gl, 2, gl.LINEAR);
            this.hasMips = false;
        }
        this.resizeGrid(1, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    resizeGrid(width, height) {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.processed);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
        // Attach allocated storage. Some mobile drivers lose the attachment when its size changes.
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.processed, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            throw new Error('The graphics processor could not allocate the print preview.');
        }
        this.gridWidth = width;
        this.gridHeight = height;
    }

    upload(frame) {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, frame);
    }

    process(settings) {
        const gl = this.gl;
        const { pixel, contrast, threshold, pattern, colors } = settings;
        const width = Math.ceil(this.width / pixel);
        const height = Math.ceil(this.height / pixel);
        if (width !== this.gridWidth || height !== this.gridHeight) {
            this.resizeGrid(width, height);
        }
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.matrices[pattern]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
        gl.viewport(0, 0, width, height);
        const { handle, uniforms: u } = this.effect;
        gl.useProgram(handle);
        gl.uniform1i(u.source, 0);
        gl.uniform1i(u.matrix, 1);
        gl.uniform1i(u.patternSize, patterns[pattern].size);
        gl.uniform1i(u.count, colors.length);
        gl.uniform1i(u.technique, settings.process);
        gl.uniform2f(u.size, this.width, this.height);
        gl.uniform1f(u.block, pixel);
        gl.uniform1f(u.contrast, contrast);
        gl.uniform1f(u.threshold, threshold);
        // The palette can be edited in place while a movie is playing.
        if (!this.palette || colors.length !== this.palette.length || colors.some((color, i) => color !== this.palette[i])) {
            gl.uniform3fv(u['colors[0]'], sortedColors(colors).flat().map(channel => channel / 255));
            this.palette = colors.slice();
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.pixel = pixel;
        this.mipsValid = false;
    }

    present(split = 0, displayWidth = this.width, displayHeight = this.height) {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        displayWidth = Math.max(1, Math.min(this.width, Math.round(displayWidth)));
        displayHeight = Math.max(1, Math.min(this.height, Math.round(displayHeight)));
        if (this.canvas.width !== displayWidth) this.canvas.width = displayWidth;
        if (this.canvas.height !== displayHeight) this.canvas.height = displayHeight;
        gl.viewport(0, 0, displayWidth, displayHeight);
        const footprint = Math.max(this.width / displayWidth, this.height / displayHeight) / this.pixel;
        const level = Math.max(0, Math.ceil(Math.log2(footprint / 7)));
        if (level && !this.mipsValid) {
            gl.activeTexture(gl.TEXTURE2);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
            this.hasMips = true;
            this.mipsValid = true;
        }
        const { handle, uniforms: u } = this.output;
        gl.useProgram(handle);
        gl.uniform1i(u.source, 0);
        gl.uniform1i(u.processed, 2);
        gl.uniform2f(u.size, this.width, this.height);
        gl.uniform1i(u.block, this.pixel);
        gl.uniform2f(u.displaySize, displayWidth, displayHeight);
        gl.uniform1i(u.level, level);
        gl.uniform1f(u.split, split);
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
        for (const handle of [this.source, this.processed, ...this.matrices]) gl.deleteTexture(handle);
        gl.deleteFramebuffer(this.buffer);
        gl.deleteProgram(this.effect.handle);
        gl.deleteProgram(this.output.handle);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}
