type Pixels = TexImageSource | ArrayBufferView;
type Format = 'RGBA8' | 'RGBA16F' | 'RGBA32F' | 'R16F' | 'R32F' | 'RG8';
export interface TextureOptions {
  format?: Format;
  w?: number;
  h?: number;
  layers?: number;
  data?: Pixels | null;
  smooth?: boolean;
  mip?: boolean;
  wrap?: 'REPEAT' | 'CLAMP_TO_EDGE' | 'MIRRORED_REPEAT';
  levels?: number;
}
interface Texture {
  id: WebGLTexture;
  unit: number;
  kind: number;
  mip: boolean;
  dirty?: boolean;
  format: Format;
  w: number;
  h: number;
  layout: number;
  type: number;
}
type Uniform = number | boolean | number[] | number[][];
export type Uniforms = Record<string, Uniform>;
export type Graphics = ReturnType<typeof GPU>;
export type Program = ReturnType<Graphics['program']>;
export type Target = ReturnType<Graphics['target']>;
// The graphics card, with less ceremony. A texture has a name, and a program uses
// whichever textures its own source mentions, so nothing has to be numbered or kept in order.
const COVER = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,1.,1.);}`;

// Constants and pieces of shader, one after another, as one source.
const number = (x: number) => {
  const t = String(+x.toFixed(6)),
    n = /[.e]/.test(t) ? t : t + '.';
  return x < 0 ? `(${n})` : n;
};
const constant = (v: number | number[]) =>
  Array.isArray(v) ? `vec${v.length}(${v.map(number).join()})` : number(v);
export const constants = (values: Record<string, number | number[]>) =>
  Object.entries(values)
    .map(([name, v]) => `const ${Array.isArray(v) ? 'vec' + v.length : 'float'} ${name}=${constant(v)};`)
    .join('\n') + '\n';
export const shader = (...parts: string[]) =>
  '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;\n' +
  parts.join('\n');

export function GPU(gl: WebGL2RenderingContext) {
  const textures: Record<string, Texture> = {},
    fine = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  // ---- Textures
  // The whole scene fits in the 32 combined texture units guaranteed by WebGL 2.
  // Give each name a permanent unit, even if its shader arrives before the texture.
  // A pass then needs no rebinds, and replacing the album keeps its samplers valid.
  const units = new Map<string, number>();
  function unit(name: string) {
    let index = units.get(name);
    if (index === undefined) {
      index = units.size;
      units.set(name, index);
    }
    return index;
  }

  // Makes one, or gives one another size. `w` and `h` can wait until it is known what goes in it.
  function texture(
    name: string,
    {
      format = 'RGBA8',
      w = 0,
      h = 0,
      layers,
      data = null,
      smooth = true,
      mip = false,
      wrap = 'CLAMP_TO_EDGE',
      levels,
    }: TextureOptions = {},
  ) {
    let t = textures[name];
    if (!t || layers) {
      if (t) gl.deleteTexture(t.id);
      const kind = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D,
        filter = smooth ? gl.LINEAR : gl.NEAREST,
        put = (
          key:
            | 'TEXTURE_MIN_FILTER'
            | 'TEXTURE_MAG_FILTER'
            | 'TEXTURE_WRAP_S'
            | 'TEXTURE_WRAP_T'
            | 'TEXTURE_MAX_LEVEL',
          value: number,
        ) => gl.texParameteri(kind, gl[key], value);
      t = textures[name] = {
        id: gl.createTexture(),
        unit: unit(name),
        kind,
        mip,
        format,
        w,
        h,
        layout: gl.RGBA,
        type: gl.UNSIGNED_BYTE,
      };
      gl.activeTexture(gl.TEXTURE0 + t.unit);
      gl.bindTexture(kind, t.id);
      put('TEXTURE_MIN_FILTER', mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
      put('TEXTURE_MAG_FILTER', filter);
      put('TEXTURE_WRAP_S', gl[wrap]);
      put('TEXTURE_WRAP_T', wrap === 'REPEAT' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      if (levels) put('TEXTURE_MAX_LEVEL', levels);
      if (mip && fine) gl.texParameterf(kind, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      if (layers)
        gl.texStorage3D(kind, Math.floor(Math.log2(Math.max(w, h))) + 1, gl[format], w, h, layers);
    }
    Object.assign(t, {
      format,
      w,
      h,
      layout: format.startsWith('RGBA') ? gl.RGBA : format === 'RG8' ? gl.RG : gl.RED,
      type: format.endsWith('8') ? gl.UNSIGNED_BYTE : gl.FLOAT,
    });
    if (w && !layers) write(name, data, undefined, true);
    return t;
  }
  // Puts numbers in it, or a picture of any size.
  function write(name: string, data: Pixels | null, layer?: number, allocate = false) {
    const t = textures[name],
      { kind, format, w, h, layout, type } = t;
    gl.activeTexture(gl.TEXTURE0 + t.unit);
    if (layer !== undefined) {
      if (!data || ArrayBuffer.isView(data)) throw Error('Texture layers need an image');
      gl.texSubImage3D(kind, 0, 0, 0, layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
      // Generating mipmaps touches every layer. Do it once when the book is next seen,
      // even if several pages and both photographs have arrived in the meantime.
      t.dirty = t.mip;
      return;
    }
    if (data && !ArrayBuffer.isView(data)) gl.texImage2D(kind, 0, gl[format], layout, type, data);
    else if (allocate) gl.texImage2D(kind, 0, gl[format], w, h, 0, layout, type, data);
    else if (data) gl.texSubImage2D(kind, 0, 0, 0, w, h, layout, type, data);
    if (t.mip && data) gl.generateMipmap(kind);
  }
  function shrink(name: string) {
    const { kind, unit } = textures[name];
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.generateMipmap(kind);
  }

  // ---- Programs
  function program(fragment: string, vertex = COVER) {
    const p = gl.createProgram(),
      stages = (
        [
          [gl.VERTEX_SHADER, vertex],
          [gl.FRAGMENT_SHADER, fragment],
        ] as const
      ).map(([kind, source]) => {
        const s = gl.createShader(kind);
        if (!s) throw Error('Shader allocation failed');
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(p, s);
        return s;
      });
    gl.linkProgram(p);
    // The card compiles several at once if it is not asked about each of them in turn, so
    // nothing is asked until a program is first used.
    let uniforms: Record<string, (value: Uniform) => void>, layers: string[];
    function find() {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw Error(
          stages
            .map((s) => gl.getShaderInfoLog(s))
            .filter(Boolean)
            .join('\n') ||
            gl.getProgramInfoLog(p) ||
            'Program linking failed',
        );
      uniforms = {};
      layers = [];
      gl.useProgram(p);
      for (let i = 0, n = Number(gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)); i < n; i++) {
        const { name, type, size } = gl.getActiveUniform(p, i)!,
          at = gl.getUniformLocation(p, name),
          plain = name.replace('[0]', '');
        if (type === gl.SAMPLER_2D || type === gl.SAMPLER_2D_ARRAY) {
          gl.uniform1i(at, unit(plain));
          if (type === gl.SAMPLER_2D_ARRAY) layers.push(plain);
        } else
          uniforms[plain] = (value) => {
            if (!Array.isArray(value)) {
              if (type === gl.FLOAT) gl.uniform1f(at, Number(value));
              else gl.uniform1i(at, Number(value));
              return;
            }
            const values = size > 1 && Array.isArray(value[0]) ? value.flat() : (value as number[]);
            switch (type) {
              case gl.FLOAT_MAT3:
                gl.uniformMatrix3fv(at, true, values);
                break;
              case gl.FLOAT_VEC4:
                gl.uniform4fv(at, values);
                break;
              case gl.FLOAT_VEC3:
                gl.uniform3fv(at, values);
                break;
              case gl.FLOAT_VEC2:
                gl.uniform2fv(at, values);
                break;
              case gl.FLOAT:
                gl.uniform1fv(at, values);
                break;
              default:
                gl.uniform1iv(at, values);
            }
          };
      }
    }
    const self = {
      check() {
        if (!uniforms) find();
        return self;
      },
      // Values are given by name. What a program does not mention, it does not mind.
      set(values: Uniforms) {
        for (const name in values) uniforms[name]?.(values[name]);
        return self;
      },
      use(values?: Uniforms) {
        self.check();
        gl.useProgram(p);
        for (const name of layers) {
          const t = textures[name];
          if (t.dirty) {
            shrink(name);
            t.dirty = false;
          }
        }
        return values ? self.set(values) : self;
      },
    };
    return self;
  }

  // ---- Places to draw
  // One or two textures of the same size, and depth if it needs it.
  function target(names: string[], { depth = false } = {}) {
    const buffer = gl.createFramebuffer(),
      { w, h } = textures[names[0]];
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    names.forEach((name, i) =>
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + i,
        gl.TEXTURE_2D,
        textures[name].id,
        0,
      ),
    );
    gl.drawBuffers(names.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const store = depth && gl.createRenderbuffer();
    if (store) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, store);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, store);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('This cannot be drawn on here');
    return {
      w,
      h,
      draw(f: () => void) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.viewport(0, 0, w, h);
        f();
      },
      drop() {
        gl.deleteFramebuffer(buffer);
        if (store) gl.deleteRenderbuffer(store);
      },
    };
  }
  // Numbers for vertices, as `sizes` per vertex, one after another. `each` is for things drawn many times over.
  function vertices(
    sizes: number[],
    data: Float32Array,
    { index, each = 0 }: { index?: Uint16Array; each?: number } = {},
  ) {
    const all = gl.createVertexArray(),
      stride = sizes.reduce((a, b) => a + b) * 4,
      buffers = [gl.createBuffer(), index ? gl.createBuffer() : null] as const;
    const fill = (data: Float32Array, index?: Uint16Array) => {
      gl.bindVertexArray(all);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      if (index) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      }
    };
    fill(data, index);
    sizes.reduce((at, n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, at * 4);
      gl.vertexAttribDivisor(i, each);
      return at + n;
    }, 0);
    gl.bindVertexArray(null);
    return {
      fill,
      use(f: () => void) {
        gl.bindVertexArray(all);
        f();
        gl.bindVertexArray(null);
      },
    };
  }
  return {
    gl,
    texture,
    write,
    shrink,
    program,
    target,
    vertices,
    textures,
    cover(this: void) {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    page() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    },
  };
}
