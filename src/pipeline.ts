import { need } from './util.ts';

const VS = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_inner;
void main() {
  fragColor = texture(u_inner, v_uv);
}`;

export interface Pipeline {
  ctx: CanvasRenderingContext2D;
  present(): void;
}

export function createPipeline(opts: { width: number; height: number }): Pipeline {
  const outer = need(
    document.querySelector<HTMLCanvasElement>('#screen'),
    'canvas#screen not found',
  );
  const gl = need(
    outer.getContext('webgl2', { antialias: false, premultipliedAlpha: false }),
    'WebGL2 not supported',
  );

  const inner = document.createElement('canvas');
  inner.width = opts.width;
  inner.height = opts.height;
  const ctx = need(
    inner.getContext('2d', { alpha: false, desynchronized: true }),
    'Canvas 2D not supported',
  );
  ctx.imageSmoothingEnabled = false;

  function compile(type: number, src: string): WebGLShader {
    const sh = need(gl.createShader(type), 'createShader failed');
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`shader compile: ${log}`);
    }
    return sh;
  }

  const program = need(gl.createProgram(), 'createProgram failed');
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`program link: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);

  const quadBuf = need(gl.createBuffer(), 'createBuffer failed');
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const aPos = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const tex = need(gl.createTexture(), 'createTexture failed');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, opts.width, opts.height);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

  let lastW = -1;
  let lastH = -1;
  let lastVx = -1;
  let lastVy = -1;
  let lastVw = -1;
  let lastVh = -1;

  function present(): void {
    const dpr = window.devicePixelRatio || 1;
    const W = Math.floor(window.innerWidth * dpr);
    const H = Math.floor(window.innerHeight * dpr);
    if (outer.width !== W) outer.width = W;
    if (outer.height !== H) outer.height = H;

    if (W !== lastW || H !== lastH) {
      gl.clearColor(0, 0, 0, 1);
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const scale = Math.min(W / opts.width, H / opts.height);
      const vw = Math.round(opts.width * scale);
      const vh = Math.round(opts.height * scale);
      lastVx = Math.round((W - vw) / 2);
      lastVy = Math.round((H - vh) / 2);
      lastVw = vw;
      lastVh = vh;
      lastW = W;
      lastH = H;
    }

    gl.viewport(lastVx, lastVy, lastVw, lastVh);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, inner);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return { ctx, present };
}
