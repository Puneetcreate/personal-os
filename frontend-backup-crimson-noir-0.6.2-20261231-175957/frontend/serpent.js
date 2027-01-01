/*
 * Personal OS — Crimson Serpent / 0.5.0
 * A single, continuous textured 3D tube travelling around the app frame.
 * The tube is UV-textured from the approved crimson snake reference, lit in
 * WebGL, and split into far/near passes so the physical rail occludes it.
 */
(() => {
  'use strict';

  const stage = document.getElementById('serpentStage');
  const backCanvas = document.getElementById('serpentBackCanvas');
  const frontCanvas = document.getElementById('serpentFrontCanvas');
  const backHeadCanvas = document.getElementById('serpentBackHeadCanvas');
  const frontHeadCanvas = document.getElementById('serpentFrontHeadCanvas');
  const fallbackBackCanvas = document.getElementById('serpentFallbackBackCanvas');
  const fallbackFrontCanvas = document.getElementById('serpentFallbackFrontCanvas');
  if (!stage || !backCanvas || !frontCanvas || !backHeadCanvas || !frontHeadCanvas || !fallbackBackCanvas || !fallbackFrontCanvas) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const headImage = new Image();
  headImage.decoding = 'async';
  headImage.src = new URL('./assets/celestial-serpent-head.png', import.meta.url).href;
  let headTextureCanvas = null;

  const scaleImage = new Image();
  scaleImage.decoding = 'async';
  scaleImage.src = new URL('./assets/serpent-scale-reference.png', import.meta.url).href;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
  const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
  const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
  const mul = (a, s) => v3(a.x * s, a.y * s, a.z * s);
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const norm = (a) => {
    const m = Math.hypot(a.x, a.y, a.z) || 1;
    return v3(a.x / m, a.y / m, a.z / m);
  };

  let width = 1;
  let height = 1;
  let dpr = 1;
  let route = null;
  let elapsed = 0;
  let lastFrame = 0;
  let rafId = 0;
  let mesh = null;
  let textureCanvas = null;
  let bodyLen = 0;
  let pitch = 0;
  let orbitRadius = 0;

  const FRAME_INSET = 19;
  const FRAME_RADIUS = 36;
  const RAIL_RADIUS = 9.5;
  const BODY_RADIUS = 20.5;
  const BODY_LENGTH_RATIO = 0.62;
  const WRAPS_PER_PERIMETER = 2.05;
  const CRAWL_SPEED = 42;
  const SAMPLE_STEP = 8.5;
  const RING_SEGMENTS = 40;
  // The approved head asset is 900x361. Its true nose anchor is at roughly
  // (865, 200); use the real aspect ratio and fade the rear neck into the
  // matching 3D body so there is no visible cut edge or detached-head seam.
  const HEAD_WIDTH = 300;
  const HEAD_HEIGHT = HEAD_WIDTH * (361 / 900);
  const HEAD_NOSE_X = HEAD_WIDTH * (865 / 900);
  const HEAD_NOSE_Y = HEAD_HEIGHT * (200 / 361);

  function makeHeadTextureCanvas() {
    const c = document.createElement('canvas');
    c.width = Math.round(HEAD_WIDTH);
    c.height = Math.round(HEAD_HEIGHT);
    const ctx = c.getContext('2d');
    ctx.drawImage(headImage, 0, 0, c.width, c.height);
    // The rear 30% of the neck is softly blended over the body mesh. The
    // scales remain opaque toward the skull, while the back edge cannot read
    // as a pasted-on cutout. This creates a continuous neck-to-body transition.
    const fade = ctx.createLinearGradient(0, 0, c.width * 0.36, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.24, 'rgba(0,0,0,.18)');
    fade.addColorStop(0.62, 'rgba(0,0,0,.78)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }

  function buildRoute() {
    const r = Math.min(FRAME_RADIUS, Math.max(18, Math.min(width, height) * 0.1));
    const left = FRAME_INSET + r;
    const right = width - FRAME_INSET - r;
    const top = FRAME_INSET;
    const bottom = height - FRAME_INSET;
    const horizontal = Math.max(1, right - left);
    const vertical = Math.max(1, bottom - top - 2 * r);
    const q = Math.PI * r / 2;
    const lengths = [horizontal, q, vertical, q, horizontal, q, vertical, q];
    const total = lengths.reduce((sum, n) => sum + n, 0);

    function point(distance) {
      let d = ((distance % total) + total) % total;
      let x = left, y = top, tx = 1, ty = 0;
      for (let i = 0; i < lengths.length; i += 1) {
        const len = lengths[i];
        if (d <= len || i === lengths.length - 1) {
          const t = clamp(d / Math.max(len, 0.001), 0, 1);
          if (i === 0) { x = left + t * horizontal; y = top; tx = 1; ty = 0; }
          else if (i === 1) { const a = -Math.PI / 2 + t * Math.PI / 2; x = right + r * Math.cos(a); y = top + r + r * Math.sin(a); tx = -Math.sin(a); ty = Math.cos(a); }
          else if (i === 2) { x = width - FRAME_INSET; y = top + r + t * vertical; tx = 0; ty = 1; }
          else if (i === 3) { const a = t * Math.PI / 2; x = right + r * Math.cos(a); y = bottom - r + r * Math.sin(a); tx = -Math.sin(a); ty = Math.cos(a); }
          else if (i === 4) { x = right - t * horizontal; y = bottom; tx = -1; ty = 0; }
          else if (i === 5) { const a = Math.PI / 2 + t * Math.PI / 2; x = left + r * Math.cos(a); y = bottom - r + r * Math.sin(a); tx = -Math.sin(a); ty = Math.cos(a); }
          else if (i === 6) { x = FRAME_INSET; y = bottom - r - t * vertical; tx = 0; ty = -1; }
          else { const a = Math.PI + t * Math.PI / 2; x = left + r * Math.cos(a); y = top + r + r * Math.sin(a); tx = -Math.sin(a); ty = Math.cos(a); }
          return { x, y, tx, ty, nx: -ty, ny: tx, total };
        }
        d -= len;
      }
      return { x: left, y: top, tx: 1, ty: 0, nx: 0, ny: 1, total };
    }
    return { point, total };
  }

  function makeTextureCanvas() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, '#2d0711'); bg.addColorStop(.22, '#7c1425');
    bg.addColorStop(.5, '#4c0a18'); bg.addColorStop(.78, '#7b1424'); bg.addColorStop(1, '#25060f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);

    const tile = document.createElement('canvas');
    tile.width = 256; tile.height = 256;
    const tctx = tile.getContext('2d');
    const tileBase = tctx.createLinearGradient(0, 0, 256, 256);
    tileBase.addColorStop(0, '#8b2432'); tileBase.addColorStop(.5, '#54101d'); tileBase.addColorStop(1, '#2a0712');
    tctx.fillStyle = tileBase; tctx.fillRect(0, 0, 256, 256);
    if (scaleImage.complete && scaleImage.naturalWidth) {
      // Use the actual photographed/generative reference scales as the surface material.
      tctx.drawImage(scaleImage, 0, 0, scaleImage.naturalWidth, scaleImage.naturalHeight, 0, 0, 256, 128);
      tctx.save(); tctx.translate(0, 256); tctx.scale(1, -1);
      tctx.drawImage(scaleImage, 0, 0, scaleImage.naturalWidth, scaleImage.naturalHeight, 0, 0, 256, 128);
      tctx.restore();
    }
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, c.width, c.height); }

    // A continuous ivory ventral band with individual broad belly scutes.
    const bellyY = 205, bellyH = 102;
    const belly = ctx.createLinearGradient(0, bellyY, 0, bellyY + bellyH);
    belly.addColorStop(0, '#6e4b3d'); belly.addColorStop(.08, '#c7a98d');
    belly.addColorStop(.32, '#f1dfc7'); belly.addColorStop(.62, '#d7bea2');
    belly.addColorStop(.92, '#a77e64'); belly.addColorStop(1, '#563327');
    ctx.fillStyle = belly; ctx.fillRect(0, bellyY, c.width, bellyH);
    // Raised side seams where the dorsal scales meet the belly plates.
    for (const y of [bellyY + 2, bellyY + bellyH - 2]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y);
      ctx.strokeStyle = 'rgba(227,178,112,.74)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, y + 3); ctx.lineTo(c.width, y + 3);
      ctx.strokeStyle = 'rgba(35,8,13,.74)'; ctx.lineWidth = 2; ctx.stroke();
    }
    for (let x = -16; x < c.width + 80; x += 86) {
      ctx.beginPath();
      ctx.moveTo(x, bellyY + 7);
      ctx.bezierCurveTo(x + 16, bellyY + 34, x - 11, bellyY + 66, x + 8, bellyY + bellyH - 8);
      ctx.strokeStyle = 'rgba(83,51,39,.58)'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 2, bellyY + 11);
      ctx.bezierCurveTo(x + 12, bellyY + 36, x - 14, bellyY + 64, x + 5, bellyY + bellyH - 12);
      ctx.strokeStyle = 'rgba(255,241,219,.48)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // Fine micro highlights keep the surface from reading as a flat vector fill.
    const edgeShade = ctx.createLinearGradient(0, 0, 0, c.height);
    edgeShade.addColorStop(0, 'rgba(5,1,5,.46)'); edgeShade.addColorStop(.16, 'rgba(0,0,0,0)');
    edgeShade.addColorStop(.5, 'rgba(0,0,0,.08)'); edgeShade.addColorStop(.84, 'rgba(0,0,0,0)');
    edgeShade.addColorStop(1, 'rgba(5,1,5,.46)');
    ctx.fillStyle = edgeShade; ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  const VERTEX_SHADER = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec3 aTangent;
    attribute vec2 aUv;
    uniform vec2 uResolution;
    varying vec3 vNormal;
    varying vec3 vTangent;
    varying vec2 vUv;
    varying float vDepth;
    void main() {
      float perspective = 1.0 + aPosition.z * 0.00045;
      vec2 p = (aPosition.xy - uResolution * 0.5) * perspective + uResolution * 0.5;
      gl_Position = vec4(p.x / uResolution.x * 2.0 - 1.0,
                         1.0 - p.y / uResolution.y * 2.0,
                         -aPosition.z / 180.0, 1.0);
      vNormal = aNormal;
      vTangent = aTangent;
      vUv = aUv;
      vDepth = aPosition.z;
    }
  `;
  const FRAGMENT_SHADER = `
    precision highp float;
    uniform sampler2D uTexture;
    uniform float uSide;
    uniform vec2 uTexel;
    varying vec3 vNormal;
    varying vec3 vTangent;
    varying vec2 vUv;
    varying float vDepth;
    void main() {
      if (uSide < 0.0 && vDepth > 0.0) discard;
      if (uSide > 0.0 && vDepth <= 0.0) discard;
      vec4 tex = texture2D(uTexture, vUv);
      float hL = dot(texture2D(uTexture, vUv - vec2(uTexel.x, 0.0)).rgb, vec3(.299, .587, .114));
      float hR = dot(texture2D(uTexture, vUv + vec2(uTexel.x, 0.0)).rgb, vec3(.299, .587, .114));
      float hD = dot(texture2D(uTexture, vUv - vec2(0.0, uTexel.y)).rgb, vec3(.299, .587, .114));
      float hU = dot(texture2D(uTexture, vUv + vec2(0.0, uTexel.y)).rgb, vec3(.299, .587, .114));
      vec3 tangent = normalize(vTangent);
      vec3 bitangent = normalize(cross(vNormal, tangent));
      vec3 bump = normalize(vec3((hL - hR) * 2.4, (hD - hU) * 2.0, 1.0));
      vec3 n = normalize(tangent * bump.x + bitangent * bump.y + normalize(vNormal) * bump.z);
      vec3 lightDir = normalize(vec3(-0.34, -0.62, 0.72));
      float diffuse = 0.60 + 0.44 * max(dot(n, lightDir), 0.0);
      vec3 viewDir = vec3(0.0, 0.0, 1.0);
      vec3 halfDir = normalize(lightDir + viewDir);
      float spec = pow(max(dot(n, halfDir), 0.0), 34.0) * 0.42;
      float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0) * 0.20;
      float backDim = uSide < 0.0 ? 0.76 : 1.0;
      vec3 color = tex.rgb * diffuse * backDim;
      color += vec3(1.0, 0.75, 0.48) * spec;
      color += vec3(0.42, 0.025, 0.055) * rim;
      gl_FragColor = vec4(color, tex.a);
    }
  `;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || 'Unknown shader error';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function createRenderer(canvas, side) {
    const gl = canvas.getContext('webgl', {
      alpha: true, antialias: true, premultipliedAlpha: false,
      depth: true, stencil: false, preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('WebGL is unavailable in this WebView.');
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader link failed');
    gl.useProgram(program);

    const locations = {
      position: gl.getAttribLocation(program, 'aPosition'),
      normal: gl.getAttribLocation(program, 'aNormal'),
      uv: gl.getAttribLocation(program, 'aUv'),
      tangent: gl.getAttribLocation(program, 'aTangent'),
      resolution: gl.getUniformLocation(program, 'uResolution'),
      texture: gl.getUniformLocation(program, 'uTexture'),
      texel: gl.getUniformLocation(program, 'uTexel'),
      side: gl.getUniformLocation(program, 'uSide')
    };
    const buffers = {
      position: gl.createBuffer(), normal: gl.createBuffer(), tangent: gl.createBuffer(), uv: gl.createBuffer(), index: gl.createBuffer()
    };
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(program);
    gl.uniform1i(locations.texture, 0);
    gl.uniform2f(locations.texel, 1 / 1024, 1 / 512);
    gl.uniform1f(locations.side, side);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return { gl, program, locations, buffers, texture, side };
  }

  function resizeCanvas(canvas, ctx2d = null) {
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (ctx2d) ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const rect = stage.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || window.innerWidth));
    height = Math.max(1, Math.round(rect.height || window.innerHeight));
    resizeCanvas(backCanvas);
    resizeCanvas(frontCanvas);
    resizeCanvas(backHeadCanvas, backHeadCtx);
    resizeCanvas(frontHeadCanvas, frontHeadCtx);
    resizeCanvas(fallbackBackCanvas, fallbackBackCtx);
    resizeCanvas(fallbackFrontCanvas, fallbackFrontCtx);
    for (const renderer of [backRenderer, frontRenderer]) {
      if (!renderer) continue;
      renderer.gl.viewport(0, 0, renderer.gl.canvas.width, renderer.gl.canvas.height);
    }
    route = buildRoute();
    if (route) {
      bodyLen = route.total * BODY_LENGTH_RATIO;
      pitch = route.total / WRAPS_PER_PERIMETER;
      orbitRadius = RAIL_RADIUS + BODY_RADIUS * 0.40;
    }
  }

  function makeMesh(time) {
    const count = Math.max(180, Math.ceil(bodyLen / SAMPLE_STEP));
    const centers = [];
    const headDistance = route.total * 0.08 + time * (reduceMotion.matches ? CRAWL_SPEED * 0.4 : CRAWL_SPEED);
    for (let i = 0; i <= count; i += 1) {
      const along = bodyLen * i / count; // tail to head
      const behind = bodyLen - along;
      const distance = headDistance - behind;
      const edge = route.point(distance);
      const theta = distance * Math.PI * 2 / pitch;
      const wave = Math.sin(behind / 178 - time * 1.15) * 4.1 + Math.sin(behind / 311 - time * 0.72) * 1.9;
      const radial = norm(v3(edge.nx * Math.sin(theta), edge.ny * Math.sin(theta), Math.cos(theta)));
      const headRise = (1 - smoothstep(0, 280, behind)) * 17;
      const center = v3(
        edge.x + edge.nx * (Math.sin(theta) * orbitRadius + wave + headRise),
        edge.y + edge.ny * (Math.sin(theta) * orbitRadius + wave + headRise),
        Math.cos(theta) * orbitRadius + Math.sin(behind / 260 - time * 1.1) * 1.0
      );
      const taper = smoothstep(0, 440, along);
      const muscle = 0.965 + 0.035 * Math.sin(along / 210 + time * 0.55);
      const radius = Math.max(0.8, BODY_RADIUS * (0.075 + 0.925 * taper) * muscle);
      centers.push({ center, radial, radius, along, distance, theta, edge });
    }

    const tangentAxes = [];
    const uAxes = [];
    const vAxes = [];
    for (let i = 0; i <= count; i += 1) {
      const prev = centers[Math.max(0, i - 1)].center;
      const next = centers[Math.min(count, i + 1)].center;
      const tangent = norm(sub(next, prev));
      let u = sub(centers[i].radial, mul(tangent, dot(centers[i].radial, tangent)));
      if (Math.hypot(u.x, u.y, u.z) < 0.001) u = v3(centers[i].edge.nx, centers[i].edge.ny, 0);
      u = norm(u);
      let v = norm(cross(tangent, u));
      if (Math.hypot(v.x, v.y, v.z) < 0.001) v = v3(0, 0, 1);
      tangentAxes.push(tangent); uAxes.push(u); vAxes.push(v);
    }

    const ring = RING_SEGMENTS + 1;
    const vertexCount = (count + 1) * ring;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const tangentArray = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    let k3 = 0, k2 = 0;
    for (let i = 0; i <= count; i += 1) {
      const item = centers[i];
      for (let j = 0; j <= RING_SEGMENTS; j += 1) {
        const a = j / RING_SEGMENTS * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const n = norm(add(mul(uAxes[i], ca), mul(vAxes[i], sa)));
        const p = add(item.center, mul(n, item.radius));
        positions[k3] = p.x; positions[k3 + 1] = p.y; positions[k3 + 2] = p.z;
        normals[k3] = n.x; normals[k3 + 1] = n.y; normals[k3 + 2] = n.z;
        tangentArray[k3] = tangentAxes[i].x; tangentArray[k3 + 1] = tangentAxes[i].y; tangentArray[k3 + 2] = tangentAxes[i].z;
        uvs[k2] = item.along / 600; // larger, less repetitive photographic scale-texture span
        uvs[k2 + 1] = j / RING_SEGMENTS;
        k3 += 3; k2 += 2;
      }
    }
    const indices = new Uint16Array(count * RING_SEGMENTS * 6);
    let ki = 0;
    for (let i = 0; i < count; i += 1) {
      for (let j = 0; j < RING_SEGMENTS; j += 1) {
        const a = i * ring + j;
        const b = (i + 1) * ring + j;
        const c = (i + 1) * ring + j + 1;
        const d = i * ring + j + 1;
        indices[ki++] = a; indices[ki++] = b; indices[ki++] = c;
        indices[ki++] = a; indices[ki++] = c; indices[ki++] = d;
      }
    }
    const head = centers[count];
    return { positions, normals, tangents: tangentArray, uvs, indices, head, headTangent: tangentAxes[count], headDistance, count, centers, tangentAxes, uAxes, vAxes };
  }

  function uploadAndDraw(renderer, data) {
    const { gl, locations, buffers } = renderer;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(renderer.program);
    gl.uniform2f(locations.resolution, width, height);
    gl.uniform1f(locations.side, renderer.side);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, renderer.texture);

    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.position);
    gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locations.position); gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normal);
    gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locations.normal); gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.tangent);
    gl.bufferData(gl.ARRAY_BUFFER, data.tangents, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locations.tangent);
    gl.vertexAttribPointer(locations.tangent, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uv);
    gl.bufferData(gl.ARRAY_BUFFER, data.uvs, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locations.uv); gl.vertexAttribPointer(locations.uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, data.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  function createFallbackPattern() {
    // Crop tightly to the real scale patch's non-transparent region so the
    // fallback repeats actual overlapping crimson scales instead of empty alpha.
    const tile = document.createElement('canvas');
    tile.width = 132; tile.height = 74;
    const ctx = tile.getContext('2d');
    const base = ctx.createLinearGradient(0, 0, 0, tile.height);
    base.addColorStop(0, '#54101c'); base.addColorStop(.35, '#8d1e30');
    base.addColorStop(.62, '#65101f'); base.addColorStop(1, '#260710');
    ctx.fillStyle = base; ctx.fillRect(0, 0, tile.width, tile.height);
    if (scaleImage.complete && scaleImage.naturalWidth) {
      const cropX = Math.round(scaleImage.naturalWidth * 0.16);
      const cropW = scaleImage.naturalWidth - cropX;
      ctx.drawImage(scaleImage, cropX, 0, cropW, scaleImage.naturalHeight, 0, 0, tile.width, tile.height);
      // A fine warm rim catches the raised scale edges.
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = .16;
      ctx.drawImage(scaleImage, cropX, 0, cropW, scaleImage.naturalHeight, 0, 0, tile.width, tile.height);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    return tile;
  }

  function projectedNormal(samples, i) {
    const a = samples[Math.max(0, i - 1)].center;
    const b = samples[Math.min(samples.length - 1, i + 1)].center;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len };
  }

  function drawFallbackRun(ctx, samples, start, end) {
    if (end - start < 2) return;
    const points = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = start; i <= end; i += 1) {
      const p = samples[i], n = projectedNormal(samples, i);
      const w = p.radius;
      points.push({ ...p, ...n, w });
      minX = Math.min(minX, p.center.x - w - 5); minY = Math.min(minY, p.center.y - w - 5);
      maxX = Math.max(maxX, p.center.x + w + 5); maxY = Math.max(maxY, p.center.y + w + 5);
    }
    if (points.length < 3) return;
    const upper = points.map(p => [p.center.x + p.nx * p.w, p.center.y + p.ny * p.w]);
    const lower = points.slice().reverse().map(p => [p.center.x - p.nx * p.w, p.center.y - p.ny * p.w]);
    const polygon = upper.concat(lower);

    ctx.save();
    // Grounded contact shadow, then the rounded muscular body silhouette.
    ctx.beginPath();
    ctx.moveTo(polygon[0][0] + 1, polygon[0][1] + 5);
    for (let i = 1; i < polygon.length; i += 1) ctx.lineTo(polygon[i][0] + 1, polygon[i][1] + 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.shadowColor = 'rgba(0,0,0,.72)'; ctx.shadowBlur = 12; ctx.fill();
    ctx.shadowBlur = 0;

    ctx.beginPath(); ctx.moveTo(...polygon[0]);
    for (let i = 1; i < polygon.length; i += 1) {
      const prev = polygon[i - 1], cur = polygon[i];
      ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + cur[0]) * .5, (prev[1] + cur[1]) * .5);
    }
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(minX, minY, maxX, maxY);
    bodyGrad.addColorStop(0, '#25050e'); bodyGrad.addColorStop(.18, '#7f1426');
    bodyGrad.addColorStop(.40, '#c53d4b'); bodyGrad.addColorStop(.54, '#85182a');
    bodyGrad.addColorStop(.78, '#4a0b19'); bodyGrad.addColorStop(1, '#17040a');
    ctx.fillStyle = bodyGrad; ctx.fill();
    ctx.strokeStyle = 'rgba(14,2,8,.88)'; ctx.lineWidth = 1.8; ctx.stroke();

    // The scale plate image is clipped onto the full continuous body, not
    // repeated as separate floating stickers.
    ctx.save();
    ctx.beginPath(); ctx.moveTo(...polygon[0]);
    for (let i = 1; i < polygon.length; i += 1) ctx.lineTo(...polygon[i]);
    ctx.closePath(); ctx.clip();
    if (fallbackPattern) {
      ctx.globalAlpha = .78; ctx.fillStyle = fallbackPattern;
      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    }
    const shine = ctx.createLinearGradient(minX, minY, maxX, maxY);
    shine.addColorStop(0, 'rgba(13,1,5,.46)'); shine.addColorStop(.38, 'rgba(255,193,165,.13)');
    shine.addColorStop(.62, 'rgba(255,94,92,.06)'); shine.addColorStop(1, 'rgba(4,1,3,.5)');
    ctx.globalAlpha = 1; ctx.fillStyle = shine; ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    ctx.restore();

    // Specular ridge and dark lower contour give the body a round, wet finish.
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = p.center.x + p.nx * p.w * .48, y = p.center.y + p.ny * p.w * .48;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,214,188,.48)'; ctx.lineWidth = 2.1; ctx.shadowColor = 'rgba(255,101,91,.26)'; ctx.shadowBlur = 5; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = p.center.x - p.nx * p.w * .82, y = p.center.y - p.ny * p.w * .82;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.strokeStyle = 'rgba(10,1,5,.82)'; ctx.lineWidth = 2.4; ctx.stroke();

    // Show the same ivory segmented underside whenever it rolls toward camera.
    const bellyPts = [];
    for (const p of points) {
      // The ventral plates are on the underside of the tube. They should only
      // show when that underside rotates toward the viewer, not as a permanent stripe.
      const bx = -p.radial.x, by = -p.radial.y;
      const mag = Math.hypot(bx, by);
      if (p.radial.z < -0.08 && mag > .34) {
        bellyPts.push({ x: p.center.x + bx / mag * p.w * .30, y: p.center.y + by / mag * p.w * .30, p, bx: bx / mag, by: by / mag });
      } else bellyPts.push(null);
    }
    let run = [];
    const drawBelly = (items) => {
      if (items.length < 3) return;
      const averageRadius = items.reduce((sum, q) => sum + q.p.radius, 0) / items.length;
      ctx.beginPath(); items.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.strokeStyle = 'rgba(25,8,9,.88)'; ctx.lineWidth = averageRadius * .74; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.beginPath(); items.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      const cream = ctx.createLinearGradient(minX, minY, maxX, maxY);
      cream.addColorStop(0, '#8d6958'); cream.addColorStop(.22, '#d4b99a'); cream.addColorStop(.52, '#f2e1ca'); cream.addColorStop(.82, '#c5a486'); cream.addColorStop(1, '#785443');
      ctx.strokeStyle = cream; ctx.lineWidth = averageRadius * .54; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      // Individual crosswise scute seams, with a tiny lit edge for depth.
      for (let i = 2; i < items.length - 2; i += 3) {
        const q = items[i], n = projectedNormal(samples, start + i), span = q.p.radius * .23;
        ctx.beginPath(); ctx.moveTo(q.x - n.tx * span, q.y - n.ty * span); ctx.lineTo(q.x + n.tx * span, q.y + n.ty * span);
        ctx.strokeStyle = 'rgba(75,46,36,.58)'; ctx.lineWidth = 1.15; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(q.x - n.tx * span, q.y - n.ty * span - .7); ctx.lineTo(q.x + n.tx * span, q.y + n.ty * span - .7);
        ctx.strokeStyle = 'rgba(255,238,216,.42)'; ctx.lineWidth = .7; ctx.stroke();
      }
    };
    for (const q of bellyPts) {
      if (q) run.push(q); else { drawBelly(run); run = []; }
    }
    drawBelly(run);
    ctx.restore();
  }

  function drawFallbackBody(ctx, samples, side) {
    if (!ctx || !samples || samples.length < 3) return;
    ctx.clearRect(0, 0, width, height);
    let runStart = -1;
    for (let i = 0; i < samples.length; i += 1) {
      const visible = side === 'front' ? samples[i].center.z >= 0 : samples[i].center.z < 0;
      if (visible && runStart < 0) runStart = i;
      if ((!visible || i === samples.length - 1) && runStart >= 0) {
        drawFallbackRun(ctx, samples, runStart, visible ? i : i - 1);
        runStart = -1;
      }
    }
  }

  function drawHead(ctx, data) {
    ctx.clearRect(0, 0, width, height);
    if (!headTextureCanvas || !headImage.complete || !headImage.naturalWidth) return;
    const head = data.head;
    const t = data.headTangent;
    const angle = Math.atan2(t.y, t.x);
    const isFront = head.center.z >= 0;
    // The nose is positioned on the moving centreline. The neck/body section
    // extends backwards and overlaps the textured tube, eliminating a detached badge.
    const depthScale = isFront ? 1 : 0.92;
    ctx.save();
    // Anchor the artwork directly to the same 3D centreline as the tube.
    // The previous extra normal offset pulled the neck away from the body.
    ctx.translate(head.center.x, head.center.y);
    ctx.rotate(angle + 0.035 * Math.sin(elapsed * 0.8));
    ctx.scale(depthScale, depthScale);
    ctx.shadowColor = 'rgba(0,0,0,.86)';
    ctx.shadowBlur = isFront ? 15 : 9;
    ctx.shadowOffsetY = isFront ? 5 : 2;
    ctx.drawImage(headTextureCanvas, -HEAD_NOSE_X, -HEAD_NOSE_Y, HEAD_WIDTH, HEAD_HEIGHT);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // Small, restrained wet highlight on the head; tongue is already in the reference artwork.
    const glint = 0.10 + 0.07 * (0.5 + 0.5 * Math.sin(elapsed * 1.4));
    ctx.fillStyle = `rgba(255,224,190,${glint})`;
    ctx.beginPath(); ctx.ellipse(HEAD_WIDTH * .73 - HEAD_NOSE_X, HEAD_HEIGHT * .31 - HEAD_NOSE_Y, 3.8, 1.4, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return isFront;
  }

  let backRenderer = null;
  let frontRenderer = null;
  let backHeadCtx = null;
  let frontHeadCtx = null;
  let fallbackBackCtx = null;
  let fallbackFrontCtx = null;
  let fallbackPattern = null;

  function clearHeadCanvases() {
    backHeadCtx?.clearRect(0, 0, width, height);
    frontHeadCtx?.clearRect(0, 0, width, height);
  }

  function render(time) {
    if (!route || width < 240 || height < 240) return;
    const data = makeMesh(time);
    if (backRenderer && frontRenderer) {
      uploadAndDraw(backRenderer, data);
      uploadAndDraw(frontRenderer, data);
    } else if (fallbackBackCtx && fallbackFrontCtx) {
      drawFallbackBody(fallbackBackCtx, data.centers, 'back');
      drawFallbackBody(fallbackFrontCtx, data.centers, 'front');
    }
    clearHeadCanvases();
    const isFront = data.head.center.z >= 0;
    drawHead(isFront ? frontHeadCtx : backHeadCtx, data);
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    elapsed += dt;
    render(elapsed);
    rafId = requestAnimationFrame(frame);
  }

  function stop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; lastFrame = 0; }
  function start() { if (!rafId && !document.hidden) rafId = requestAnimationFrame(frame); }

  async function init() {
    try {
      await Promise.all([headImage.decode().catch(() => null), scaleImage.decode().catch(() => null)]);
      textureCanvas = makeTextureCanvas();
      headTextureCanvas = makeHeadTextureCanvas();
      backRenderer = createRenderer(backCanvas, -1.0);
      frontRenderer = createRenderer(frontCanvas, 1.0);
      backHeadCtx = backHeadCanvas.getContext('2d', { alpha: true });
      frontHeadCtx = frontHeadCanvas.getContext('2d', { alpha: true });
      fallbackBackCtx = fallbackBackCanvas.getContext('2d', { alpha: true });
      fallbackFrontCtx = fallbackFrontCanvas.getContext('2d', { alpha: true });
      const p = createFallbackPattern();
      fallbackPattern = fallbackBackCtx.createPattern(p, 'repeat');
      resize();
      start();
      stage.dataset.ready = 'true';
      stage.dataset.renderer = 'webgl';
    } catch (error) {
      console.warn('[Personal OS] WebGL unavailable; using the textured full-body fallback renderer.', error);
      backRenderer = null; frontRenderer = null;
      backHeadCtx = backHeadCanvas.getContext('2d', { alpha: true });
      frontHeadCtx = frontHeadCanvas.getContext('2d', { alpha: true });
      fallbackBackCtx = fallbackBackCanvas.getContext('2d', { alpha: true });
      fallbackFrontCtx = fallbackFrontCanvas.getContext('2d', { alpha: true });
      const p = createFallbackPattern();
      fallbackPattern = fallbackBackCtx.createPattern(p, 'repeat');
      resize();
      stage.dataset.ready = 'fallback';
      stage.dataset.renderer = 'canvas';
      start();
    }
  }

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  reduceMotion.addEventListener?.('change', () => { /* maintain animation at a gentler pace */ });
  init();
})();
