(function(global) {
  'use strict';

  var ZONE_CONFIG = {
    '200':  { camY: 1.78, lookY: 1.38, dist: 7.8,  focusY: 1.35,  heat: 0.76, pinId: 'pin-top' },
    '600':  { camY: 0.96, lookY: 0.66, dist: 8.2,  focusY: 0.65,  heat: 0.88, pinId: 'pin-shaft' },
    '900':  { camY: 0.36, lookY: 0.14, dist: 8.6,  focusY: 0.05,  heat: 0.98, pinId: 'pin-shaft' },
    '1500': { camY: -0.32, lookY: -0.62, dist: 8.0, focusY: -0.95, heat: 1.14, pinId: 'pin-tuyeres' },
    '2000': { camY: 0.18, lookY: 0.14, dist: 10.2, focusY: -1.75, heat: 1.24, pinId: 'pin-hearth' }
  };

  // 1. True HDR 3D Photo-Studio Environment (r128 RGBM-safe: pure opaque MeshBasicMaterial softboxes)
  function createStudioEnvMap(renderer) {
    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1b202b);

    // Studio enclosure walls (cool upper studio dome + warm lower foundry floor)
    var roomBox = new THREE.Mesh(
      new THREE.BoxGeometry(42, 28, 42),
      new THREE.MeshBasicMaterial({ color: 0x202634, side: THREE.BackSide })
    );
    envScene.add(roomBox);

    var ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: 0x384357, side: THREE.DoubleSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 13.5;
    envScene.add(ceiling);

    var floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: 0x52210b, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -13.5;
    envScene.add(floor);

    function addSoftbox(w, h, pos, intensity, hex) {
      var mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(intensity),
        side: THREE.DoubleSide
      });
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(pos[0], pos[1], pos[2]);
      plane.lookAt(0, 0, 0);
      envScene.add(plane);
    }

    // 5 crisp studio HDR softboxes (key, edge rim, overhead strip, fill, warm molten pit)
    addSoftbox(14, 9,  [-13, 14, 12], 4.2, '#fff5ea');
    addSoftbox(4,  17, [18, 6, 7],    2.8, '#dceaff');
    addSoftbox(18, 3,  [0, 12, -18],  3.2, '#eef4ff');
    addSoftbox(7,  7,  [8, 13, -2],   2.2, '#ffffff');
    addSoftbox(13, 6,  [-5, -10, 8],  3.4, '#ff6d1f');

    var pmrem = new THREE.PMREMGenerator(renderer);
    var rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    return rt.texture;
  }

  // 2. Fast Sobel Height-Canvas -> Tangent-Space RGB Normal Map Converter
  function heightToNormalMap(heightCanvas, strength) {
    var w = heightCanvas.width;
    var h = heightCanvas.height;
    var src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    var outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    var outCtx = outCanvas.getContext('2d');
    var outImg = outCtx.createImageData(w, h);
    var dst = outImg.data;
    var k = strength || 2.4;

    function sample(x, y) {
      var wx = (x + w) % w;
      var wy = (y + h) % h;
      return src[(wy * w + wx) * 4] / 255.0;
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var tl = sample(x - 1, y - 1);
        var tc = sample(x,     y - 1);
        var tr = sample(x + 1, y - 1);
        var ml = sample(x - 1, y);
        var mr = sample(x + 1, y);
        var bl = sample(x - 1, y + 1);
        var bc = sample(x,     y + 1);
        var br = sample(x + 1, y + 1);

        var dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        var dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        var nx = -dx * k;
        var ny = -dy * k;
        var nz = 1.0;
        var inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

        var idx = (y * w + x) * 4;
        dst[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return new THREE.CanvasTexture(outCanvas);
  }

  // 3. Brushed Dark-Anodized Welded Steel Armor PBR Maps (Diffuse + Normal + Roughness)
  function makeSteelArmorMaps() {
    var size = 512;
    var cDiff = document.createElement('canvas');
    var cHeight = document.createElement('canvas');
    var cRough = document.createElement('canvas');
    cDiff.width = cHeight.width = cRough.width = size;
    cDiff.height = cHeight.height = cRough.height = size;

    var d = cDiff.getContext('2d');
    var h = cHeight.getContext('2d');
    var r = cRough.getContext('2d');

    d.fillStyle = '#252a34';
    d.fillRect(0, 0, size, size);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);
    r.fillStyle = '#6c6c6c';
    r.fillRect(0, 0, size, size);

    var rows = 4;
    var cols = 4;
    var pw = size / cols;
    var ph = size / rows;

    for (var row = 0; row < rows; row++) {
      var shift = (row % 2) * (pw * 0.5);
      for (var col = -1; col <= cols; col++) {
        var x = col * pw + shift;
        var y = row * ph;
        var tone = 32 + ((row * 17 + col * 29) % 16);
        d.fillStyle = 'rgb(' + tone + ',' + (tone + 5) + ',' + (tone + 13) + ')';
        d.fillRect(x + 2, y + 2, pw - 4, ph - 4);

        var rVal = 74 + ((row * 23 + col * 13) % 48);
        r.fillStyle = 'rgb(' + rVal + ',' + rVal + ',' + rVal + ')';
        r.fillRect(x + 2, y + 2, pw - 4, ph - 4);

        // Chamfered recessed plate seam
        d.strokeStyle = '#141820';
        d.lineWidth = 3;
        d.strokeRect(x + 1.5, y + 1.5, pw - 3, ph - 3);
        h.strokeStyle = '#222222';
        h.lineWidth = 4;
        h.strokeRect(x + 1.5, y + 1.5, pw - 3, ph - 3);

        // Soft domed rivets along seams
        for (var rx = x + 14; rx < x + pw - 10; rx += 20) {
          [y + 9, y + ph - 9].forEach(function(ry) {
            d.fillStyle = '#475161';
            d.beginPath(); d.arc(rx, ry, 2.3, 0, Math.PI * 2); d.fill();
            var rg = h.createRadialGradient(rx, ry, 0.4, rx, ry, 3.0);
            rg.addColorStop(0, '#f0f0f0');
            rg.addColorStop(1, '#808080');
            h.fillStyle = rg;
            h.beginPath(); h.arc(rx, ry, 3.0, 0, Math.PI * 2); h.fill();
          });
        }
      }
    }

    // Fine directional horizontal brushed metal micro-grain
    for (var g = 0; g < 650; g++) {
      var gx = (g * 97) % size;
      var gy = (g * 53) % size;
      var glen = 22 + (g % 58);
      d.fillStyle = g % 2 === 0 ? 'rgba(200,215,235,0.035)' : 'rgba(8,10,14,0.08)';
      d.fillRect(gx, gy, glen, 1);
      h.fillStyle = g % 2 === 0 ? 'rgba(210,210,210,0.08)' : 'rgba(50,50,50,0.08)';
      h.fillRect(gx, gy, glen, 1);
      r.fillStyle = g % 2 === 0 ? 'rgba(165,165,165,0.09)' : 'rgba(70,70,70,0.09)';
      r.fillRect(gx, gy, glen, 1);
    }

    var map = new THREE.CanvasTexture(cDiff);
    var normalMap = heightToNormalMap(cHeight, 2.3);
    var roughnessMap = new THREE.CanvasTexture(cRough);
    [map, normalMap, roughnessMap].forEach(function(t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 2);
    });
    return { map: map, normalMap: normalMap, roughnessMap: roughnessMap };
  }

  // 4. Tactile Chamotte Refractory Firebrick PBR Maps (Diffuse + Normal + Emissive)
  function makeFirebrickMaps() {
    var size = 512;
    var cDiff = document.createElement('canvas');
    var cHeight = document.createElement('canvas');
    var cEmis = document.createElement('canvas');
    cDiff.width = cHeight.width = cEmis.width = size;
    cDiff.height = cHeight.height = cEmis.height = size;

    var d = cDiff.getContext('2d');
    var h = cHeight.getContext('2d');
    var e = cEmis.getContext('2d');

    d.fillStyle = '#26140e';
    d.fillRect(0, 0, size, size);
    h.fillStyle = '#242424';
    h.fillRect(0, 0, size, size);
    e.fillStyle = '#000000';
    e.fillRect(0, 0, size, size);

    var rows = 26;
    var rowH = size / rows;
    var colW = 52;

    for (var row = 0; row < rows; row++) {
      var heat = row / (rows - 1);
      var shift = (row % 2) * (colW * 0.5);
      for (var x = -colW; x < size + colW; x += colW) {
        var v = ((row * 19 + x * 13) % 24) - 12;
        var br = Math.min(255, Math.max(30, Math.round(74 + heat * 68 + v)));
        var bg = Math.min(255, Math.max(18, Math.round(44 + heat * 16 + v * 0.4)));
        var bb = Math.min(255, Math.max(12, Math.round(32 - heat * 12)));

        d.fillStyle = 'rgb(' + br + ',' + bg + ',' + bb + ')';
        d.fillRect(x + shift + 2.5, row * rowH + 2.5, colW - 5, rowH - 5);

        var hTone = 175 + v * 2;
        h.fillStyle = 'rgb(' + hTone + ',' + hTone + ',' + hTone + ')';
        h.fillRect(x + shift + 3, row * rowH + 3, colW - 6, rowH - 6);

        if (heat > 0.44) {
          var gA = Math.pow((heat - 0.44) / 0.56, 1.45);
          e.strokeStyle = 'rgba(255, ' + Math.round(90 + gA * 95) + ', 14, ' + (gA * 0.85).toFixed(2) + ')';
          e.lineWidth = 2.6;
          e.strokeRect(x + shift + 1.5, row * rowH + 1.5, colW - 3, rowH - 3);
        }
      }
    }

    // Fine porous ceramic speckles
    for (var p = 0; p < 1200; p++) {
      var px = (p * 113) % size;
      var py = (p * 79) % size;
      h.fillStyle = p % 2 === 0 ? 'rgba(40,40,40,0.22)' : 'rgba(220,220,220,0.14)';
      h.fillRect(px, py, 2, 2);
    }

    var map = new THREE.CanvasTexture(cDiff);
    var normalMap = heightToNormalMap(cHeight, 2.8);
    var emissiveMap = new THREE.CanvasTexture(cEmis);
    [map, normalMap, emissiveMap].forEach(function(t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(3, 1);
    });
    return { map: map, normalMap: normalMap, emissiveMap: emissiveMap };
  }

  function makeGlowSpriteTexture(innerColor, midColor) {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    g.addColorStop(0.0, innerColor);
    g.addColorStop(0.36, midColor);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  // Smoothly chamfered cylinder standing on y = 0 (8-step curved bevels, zero razor edges)
  function drumGeometry(r, h, bevel, seg) {
    var b = Math.min(bevel || 0.08, r * 0.45, h * 0.45);
    var pts = [new THREE.Vector2(0, 0)];
    for (var i = 0; i <= 8; i++) {
      var a1 = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
      pts.push(new THREE.Vector2(r - b + Math.cos(a1) * b, b + Math.sin(a1) * b));
    }
    for (var j = 0; j <= 8; j++) {
      var a2 = (j / 8) * (Math.PI / 2);
      pts.push(new THREE.Vector2(r - b + Math.cos(a2) * b, h - b + Math.sin(a2) * b));
    }
    pts.push(new THREE.Vector2(0, h));
    return new THREE.LatheGeometry(pts, seg || 56);
  }

  // 5. Triplanar Liquid Metal GLSL Shader (Zero Vertical Stripes + Real Softbox Specular Reflections)
  function createLiquidMetalPoolMaterial(scaleFreq, speed, isSlag) {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uHeat: { value: isSlag ? 0.85 : 1.24 },
        uOpacity: { value: 1.0 },
        uScale: { value: scaleFreq || 2.8 },
        uSpeed: { value: speed || 0.34 },
        uSlag: { value: isSlag ? 1.0 : 0.0 }
      },
      vertexShader: [
        'uniform float uTime;',
        'uniform float uSpeed;',
        'varying vec3 vLocalPos;',
        'varying vec3 vLocalNormal;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWorldNormal;',
        'float waveH(vec2 p, float t) {',
        '  float w = sin(p.x * 5.0 + t * 2.2) * cos(p.y * 4.5 - t * 1.7) * 0.022;',
        '  w += sin(p.x * 10.5 - t * 3.0 + p.y * 7.8) * 0.010;',
        '  w += cos(length(p) * 8.5 - t * 2.4) * 0.010;',
        '  return w;',
        '}',
        'void main() {',
        '  vec3 pos = position;',
        '  vLocalNormal = normal;',
        '  float t = uTime * (uSpeed * 2.5);',
        '  float topMask = smoothstep(0.35, 0.85, normal.y);',
        '  float eps = 0.04;',
        '  float hC = waveH(pos.xz, t);',
        '  float hX = waveH(pos.xz + vec2(eps, 0.0), t);',
        '  float hZ = waveH(pos.xz + vec2(0.0, eps), t);',
        '  pos.y += hC * topMask;',
        '  vLocalPos = pos;',
        '  vec3 waveN = normalize(vec3(hC - hX, eps, hC - hZ));',
        '  vec3 finalN = normalize(mix(normal, waveN, topMask));',
        '  vWorldNormal = normalize(mat3(modelMatrix) * finalN);',
        '  vec4 wp = modelMatrix * vec4(pos, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uHeat;',
        'uniform float uOpacity;',
        'uniform float uScale;',
        'uniform float uSpeed;',
        'uniform float uSlag;',
        'varying vec3 vLocalPos;',
        'varying vec3 vLocalNormal;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWorldNormal;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0; float a = 0.5;',
        '  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);',
        '  for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.03; a *= 0.5; }',
        '  return v;',
        '}',
        'vec3 blackbody(float t) {',
        '  vec3 crust  = vec3(0.11, 0.04, 0.03);',
        '  vec3 cherry = vec3(0.66, 0.09, 0.01);',
        '  vec3 molten = vec3(1.00, 0.34, 0.02);',
        '  vec3 gold   = vec3(1.00, 0.78, 0.22);',
        '  vec3 white  = vec3(1.00, 0.97, 0.85);',
        '  vec3 c = mix(crust, cherry, smoothstep(0.10, 0.34, t));',
        '  c = mix(c, molten, smoothstep(0.34, 0.58, t));',
        '  c = mix(c, gold,   smoothstep(0.58, 0.83, t));',
        '  return mix(c, white, smoothstep(0.83, 1.06, t));',
        '}',
        'void main() {',
        '  // Blend top planar coordinates and side cylindrical coordinates -> zero vertical stripes',
        '  float topWeight = smoothstep(0.30, 0.78, abs(vLocalNormal.y));',
        '  vec2 pTop  = vLocalPos.xz * uScale;',
        '  vec2 pSide = vec2(atan(vLocalPos.z, vLocalPos.x) * 1.45, vLocalPos.y * 3.1) * (uScale * 0.62);',
        '  vec2 p = mix(pSide, pTop, topWeight);',
        '  float t = uTime * uSpeed;',
        '  vec2 q = vec2(fbm(p + vec2(t * 0.65, -t * 0.42)), fbm(p + vec2(-t * 0.52, t * 0.72) + 4.3));',
        '  vec2 r = vec2(fbm(p + q * 1.85 + vec2(1.7, 9.2) + t * 0.28), fbm(p + q * 1.85 + vec2(8.3, 2.8) - t * 0.22));',
        '  float f = fbm(p + r * 2.1);',
        '  float liquidRidge = 1.0 - abs(f * 2.0 - 1.0);',
        '  float temp = clamp(mix(f, liquidRidge, 0.52) * uHeat * (1.0 - uSlag * 0.22), 0.06, 1.16);',
        '  vec3 col = blackbody(temp);',
        '  // Liquid metal perturbed surface normal & studio softbox mirror speculars',
        '  vec3 N = normalize(vWorldNormal + vec3((r.x - 0.5) * 0.68, (q.x - 0.5) * 0.22, (r.y - 0.5) * 0.68));',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  vec3 R = reflect(-V, N);',
        '  float specKey = pow(max(dot(R, normalize(vec3(-0.55, 0.68, 0.48))), 0.0), 42.0);',
        '  float specRim = pow(max(dot(R, normalize(vec3(0.75, 0.35, 0.45))), 0.0), 28.0);',
        '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
        '  vec3 chromeSheen = mix(vec3(1.0, 0.70, 0.34), vec3(0.86, 0.93, 1.0), 0.38);',
        '  float metalMask = 1.0 - uSlag * 0.55;',
        '  col += chromeSheen * fresnel * (0.48 + 0.38 * temp) * metalMask;',
        '  col += vec3(1.0, 0.96, 0.88) * specKey * 0.72 * metalMask;',
        '  col += vec3(0.78, 0.88, 1.0) * specRim * 0.36 * metalMask;',
        '  gl_FragColor = vec4(col, uOpacity);',
        '}'
      ].join('\n')
    });
  }

  // 6. Glossy Pouring Liquid Metal Stream Shader (Meniscus Waves + Chrome-Molten Sheen)
  function createLiquidFlowMaterial(speed, isSlag) {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uSpeed: { value: speed || 2.3 },
        uIsSlag: { value: isSlag ? 1.0 : 0.0 }
      },
      vertexShader: [
        'uniform float uTime;',
        'varying vec2 vUv;',
        'varying vec3 vNormalW;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vUv = uv;',
        '  float pulse = 1.0 + sin(uv.x * 18.0 - uTime * 7.5) * 0.08;',
        '  vec3 pos = position + normal * (pulse - 1.0) * 0.03;',
        '  vNormalW = normalize(mat3(modelMatrix) * normal);',
        '  vec4 wp = modelMatrix * vec4(pos, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uOpacity;',
        'uniform float uSpeed;',
        'uniform float uIsSlag;',
        'varying vec2 vUv;',
        'varying vec3 vNormalW;',
        'varying vec3 vWorldPos;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
        'void main() {',
        '  vec2 flowUv = vec2(vUv.x * 7.5 - uTime * uSpeed, vUv.y * 4.5);',
        '  float n1 = noise(flowUv);',
        '  float n2 = noise(flowUv * 2.5 + vec2(-uTime * uSpeed * 0.7, n1 * 1.4));',
        '  float streak = clamp(0.46 + n1 * 0.38 + n2 * 0.34 - vUv.x * 0.10, 0.0, 1.15);',
        '  vec3 coreIron = mix(vec3(1.0, 0.34, 0.02), vec3(1.0, 0.96, 0.78), smoothstep(0.42, 0.96, streak));',
        '  vec3 coreSlag = mix(vec3(0.40, 0.09, 0.02), vec3(0.95, 0.36, 0.04), smoothstep(0.32, 0.94, streak));',
        '  vec3 col = mix(coreIron, coreSlag, uIsSlag);',
        '  vec3 N = normalize(vNormalW);',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  vec3 R = reflect(-V, N);',
        '  float spec = pow(max(dot(R, normalize(vec3(-0.5, 0.7, 0.5))), 0.0), 36.0);',
        '  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);',
        '  col += vec3(1.0, 0.85, 0.58) * (fres * 0.52 + spec * 0.65) * (1.0 - uIsSlag * 0.6);',
        '  gl_FragColor = vec4(col, uOpacity);',
        '}'
      ].join('\n')
    });
  }

  // 7. Sculpted Internal Thermal Burden Shader
  function createThermalBurdenMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uFocusY: { value: -1.75 },
        uOpacity: { value: 1.0 }
      },
      vertexShader: [
        'varying vec3 vLocalPos;',
        'varying vec3 vNormalW;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vLocalPos = position;',
        '  vNormalW = normalize(mat3(modelMatrix) * normal);',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uFocusY;',
        'uniform float uOpacity;',
        'varying vec3 vLocalPos;',
        'varying vec3 vNormalW;',
        'varying vec3 vWorldPos;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
        'void main() {',
        '  float yNorm = clamp((1.65 - vLocalPos.y) / 3.12, 0.0, 1.0);',
        '  vec2 grainCoord = vec2(atan(vLocalPos.z, vLocalPos.x) * 4.8, vLocalPos.y * 6.8);',
        '  float rock = noise(grainCoord * 2.2) * 0.62 + noise(grainCoord * 6.0) * 0.38;',
        '  float strata = sin(vLocalPos.y * 13.5 + rock * 3.2) * 0.5 + 0.5;',
        '  vec3 coolOre = mix(vec3(0.15, 0.17, 0.21), vec3(0.30, 0.22, 0.19), strata);',
        '  vec3 redBed  = mix(vec3(0.26, 0.08, 0.03), vec3(0.90, 0.25, 0.02), rock);',
        '  vec3 hotBosh = mix(vec3(0.76, 0.22, 0.02), vec3(1.00, 0.72, 0.18), smoothstep(0.32, 0.90, rock));',
        '  vec3 col = mix(coolOre, redBed, smoothstep(0.18, 0.56, yNorm));',
        '  col = mix(col, hotBosh, smoothstep(0.56, 0.95, yNorm));',
        '  float emberCrack = smoothstep(0.60, 0.94, rock) * smoothstep(0.16, 0.88, yNorm);',
        '  float pulse = 0.86 + 0.14 * sin(uTime * 2.6 + vLocalPos.y * 3.8);',
        '  col += vec3(1.0, 0.46, 0.06) * emberCrack * 0.72 * pulse;',
        '  float focusBand = exp(-pow((vLocalPos.y - uFocusY) * 1.45, 2.0));',
        '  col += vec3(1.0, 0.54, 0.14) * focusBand * 0.26;',
        '  vec3 L = normalize(vec3(-0.4, 0.75, 0.75));',
        '  float diff = 0.42 + 0.58 * max(dot(normalize(vNormalW), L), 0.0);',
        '  col *= mix(diff, 1.0, smoothstep(0.35, 0.90, yNorm));',
        '  gl_FragColor = vec4(col, uOpacity);',
        '}'
      ].join('\n')
    });
  }

  function buildCutCapGeometry(outerPts, innerPts) {
    var shape = new THREE.Shape();
    shape.moveTo(outerPts[0].x, outerPts[0].y);
    for (var i = 1; i < outerPts.length; i++) {
      shape.lineTo(outerPts[i].x, outerPts[i].y);
    }
    for (var j = innerPts.length - 1; j >= 0; j--) {
      shape.lineTo(innerPts[j].x, innerPts[j].y);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }

  var BlastFurnaceHero = {
    init: function(opts) {
      var canvas = opts.canvas;
      var container = opts.container;
      var fallbackEl = opts.fallbackEl;
      var calloutEls = opts.callouts || {};

      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch (err) {
        if (fallbackEl) fallbackEl.style.display = 'grid';
        return null;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;

      var scene = new THREE.Scene();
      scene.environment = createStudioEnvMap(renderer);

      var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0.55, 0.18, 10.2);

      // Studio 3-point lighting + dynamic furnace glow
      var hemi = new THREE.HemisphereLight(0xd4e4ff, 0x3b1a0c, 0.58);
      scene.add(hemi);

      var keyLight = new THREE.DirectionalLight(0xfff4e6, 1.75);
      keyLight.position.set(-5.8, 8.6, 6.8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0003;
      scene.add(keyLight);

      var rimLight = new THREE.DirectionalLight(0x9ac0ff, 1.15);
      rimLight.position.set(6.5, 4.4, -5.2);
      scene.add(rimLight);

      var fillLight = new THREE.DirectionalLight(0xd8e4f5, 0.55);
      fillLight.position.set(4.0, 2.5, 7.5);
      scene.add(fillLight);

      var hearthLight = new THREE.PointLight(0xff5e08, 4.0, 10.5);
      hearthLight.position.set(0, -1.55, 0.92);
      scene.add(hearthLight);

      var ladleLight = new THREE.PointLight(0xff7818, 2.7, 6.5);
      ladleLight.position.set(-2.55, -2.02, 0.65);
      scene.add(ladleLight);

      var furnaceGroup = new THREE.Group();
      scene.add(furnaceGroup);

      // Material tracker for CAD crossfade (keep transparent:false in solid 3D for crisp depth/shadows)
      var solidMaterials = [];
      function trackMat(mat, baseOpacity) {
        mat.userData.baseOpacity = baseOpacity;
        mat.transparent = false;
        mat.opacity = baseOpacity;
        solidMaterials.push(mat);
        return mat;
      }

      var shaderMaterials = [];
      var cadLineMat = new THREE.LineBasicMaterial({
        color: 0x60A5FA,
        transparent: true,
        opacity: 0
      });

      function attachMesh(geo, mat, parent, castShadow, receiveShadow, skipEdges) {
        var m = new THREE.Mesh(geo, mat);
        if (castShadow) m.castShadow = true;
        if (receiveShadow) m.receiveShadow = true;
        if (!skipEdges) {
          var edges = new THREE.EdgesGeometry(geo, 24);
          m.add(new THREE.LineSegments(edges, cadLineMat));
        }
        parent.add(m);
        return m;
      }

      var steelMaps = makeSteelArmorMaps();
      var brickMaps = makeFirebrickMaps();

      // Tactile PBR materials with distinct matte/satin/clearcoat/chrome contrast
      var armorMat = trackMat(new THREE.MeshPhysicalMaterial({
        map: steelMaps.map,
        normalMap: steelMaps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: steelMaps.roughnessMap,
        metalness: 0.90,
        roughness: 0.38,
        clearcoat: 0.35,
        clearcoatRoughness: 0.24,
        envMapIntensity: 1.4,
        side: THREE.DoubleSide
      }), 1.0);

      var mattePedestalMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1a1e26,
        metalness: 0.25,
        roughness: 0.84,
        envMapIntensity: 0.75
      }), 1.0);

      var satinIronMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: 0x202632,
        metalness: 0.88,
        roughness: 0.32,
        clearcoat: 0.45,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.35
      }), 1.0);

      var chromeMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: 0xdce2ec,
        metalness: 1.0,
        roughness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.45
      }), 1.0);

      var copperMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: 0xd1753d,
        metalness: 0.94,
        roughness: 0.22,
        clearcoat: 0.65,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.45
      }), 1.0);

      var brickMat = trackMat(new THREE.MeshStandardMaterial({
        map: brickMaps.map,
        normalMap: brickMaps.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        emissive: new THREE.Color(0xff5200),
        emissiveMap: brickMaps.emissiveMap,
        emissiveIntensity: 1.35,
        roughness: 0.86,
        metalness: 0.04,
        side: THREE.DoubleSide
      }), 1.0);

      // Liquid Metal & Thermal Shaders
      var liquidIronPoolMat = createLiquidMetalPoolMaterial(2.8, 0.34, false);
      var liquidSlagPoolMat = createLiquidMetalPoolMaterial(2.4, 0.18, true);
      var ladlePoolMat      = createLiquidMetalPoolMaterial(3.8, 0.44, false);
      var ironFlowMat       = createLiquidFlowMaterial(2.3, false);
      var slagFlowMat       = createLiquidFlowMaterial(1.1, true);
      var burdenMat         = createThermalBurdenMaterial();
      shaderMaterials.push(liquidIronPoolMat, liquidSlagPoolMat, ladlePoolMat, ironFlowMat, slagFlowMat, burdenMat);

      // Studio Ground Contact Shadow + Matte Chamfered Turntable Pedestal (Record Player / Yarn World style)
      var floorShadowTex = makeGlowSpriteTexture('rgba(0,0,0,0.88)', 'rgba(0,0,0,0.34)');
      var floorDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(13.0, 13.0),
        new THREE.MeshBasicMaterial({ map: floorShadowTex, transparent: true, depthWrite: false })
      );
      floorDisc.rotation.x = -Math.PI / 2;
      floorDisc.position.y = -2.68;
      furnaceGroup.add(floorDisc);

      var turntable = attachMesh(drumGeometry(3.45, 0.24, 0.10, 64), mattePedestalMat, furnaceGroup, true, true);
      turntable.position.set(-0.22, -2.68, 0.05);

      var turntableRim = attachMesh(new THREE.TorusGeometry(3.38, 0.018, 10, 64), chromeMat, furnaceGroup, false, false);
      turntableRim.rotation.x = Math.PI / 2;
      turntableRim.position.set(-0.22, -2.44, 0.05);

      // Smoothly chamfered furnace foundation plinths
      var plinthLower = attachMesh(drumGeometry(1.86, 0.22, 0.07, 48), satinIronMat, furnaceGroup, true, true);
      plinthLower.position.y = -2.44;
      var plinthUpper = attachMesh(drumGeometry(1.64, 0.22, 0.06, 48), satinIronMat, furnaceGroup, true, true);
      plinthUpper.position.y = -2.24;

      // Triple-Layer Thick Cutaway Shell (Outer Steel -> Copper Staves -> Inner Firebrick)
      var phiStart = Math.PI * 0.40;
      var phiLength = Math.PI * 1.20;

      var outerPts = [
        new THREE.Vector2(1.52, -2.04),
        new THREE.Vector2(1.52, -1.16),
        new THREE.Vector2(1.72, -0.52),
        new THREE.Vector2(1.72, -0.08),
        new THREE.Vector2(1.16, 1.56),
        new THREE.Vector2(1.24, 2.04),
        new THREE.Vector2(0.90, 2.26)
      ];
      var stavePts = [
        new THREE.Vector2(1.42, -2.02),
        new THREE.Vector2(1.42, -1.16),
        new THREE.Vector2(1.61, -0.52),
        new THREE.Vector2(1.61, -0.08),
        new THREE.Vector2(1.07, 1.56),
        new THREE.Vector2(1.14, 2.02),
        new THREE.Vector2(0.84, 2.26)
      ];
      var innerPts = [
        new THREE.Vector2(1.16, -2.00),
        new THREE.Vector2(1.16, -1.16),
        new THREE.Vector2(1.34, -0.52),
        new THREE.Vector2(1.34, -0.08),
        new THREE.Vector2(0.86, 1.56),
        new THREE.Vector2(0.92, 1.98),
        new THREE.Vector2(0.76, 2.26)
      ];

      attachMesh(new THREE.LatheGeometry(outerPts, 56, phiStart, phiLength), armorMat, furnaceGroup, true, true);
      attachMesh(new THREE.LatheGeometry(innerPts, 56, phiStart, phiLength), brickMat, furnaceGroup, false, true);

      // Cutaway end-caps (chrome-rimmed steel edge + refractory cross-section)
      var steelCapGeo = buildCutCapGeometry(outerPts, stavePts);
      var staveCapGeo = buildCutCapGeometry(stavePts, innerPts);
      [phiStart, phiStart + phiLength].forEach(function(ang) {
        var rotY = ang - Math.PI / 2;
        var sCap = attachMesh(steelCapGeo, chromeMat, furnaceGroup, false, false);
        sCap.rotation.y = rotY;
        var bCap = attachMesh(staveCapGeo, brickMat, furnaceGroup, false, false);
        bCap.rotation.y = rotY;
      });

      // Chamfered Liquid Metal Pool (2000 C) & Slag Layer inside Hearth (Zero vertical stripes!)
      var ironPool = attachMesh(drumGeometry(1.14, 0.38, 0.06, 56), liquidIronPoolMat, furnaceGroup, false, false, true);
      ironPool.position.y = -2.02;

      var slagPool = attachMesh(drumGeometry(1.16, 0.16, 0.04, 56), liquidSlagPoolMat, furnaceGroup, false, false, true);
      slagPool.position.y = -1.65;

      // Sculpted Irregular Internal Burden Column (Ore + Coke + Limestone)
      var burdenPts = [
        new THREE.Vector2(0.01, -1.50),
        new THREE.Vector2(1.16, -1.50),
        new THREE.Vector2(1.32, -0.52),
        new THREE.Vector2(1.32, -0.08),
        new THREE.Vector2(0.84, 1.54),
        new THREE.Vector2(0.45, 1.66),
        new THREE.Vector2(0.01, 1.74)
      ];
      var burdenGeo = new THREE.LatheGeometry(burdenPts, 48);
      var posAttr = burdenGeo.attributes.position;
      for (var v = 0; v < posAttr.count; v++) {
        var vx = posAttr.getX(v);
        var vy = posAttr.getY(v);
        var vz = posAttr.getZ(v);
        var rLen = Math.sqrt(vx * vx + vz * vz);
        if (rLen > 0.05 && vy > -1.44 && vy < 1.68) {
          var disp = (Math.sin(vy * 13.0 + vx * 5.0) * Math.cos(vz * 6.0 + vy * 8.0)) * 0.032;
          posAttr.setX(v, vx * (1 + disp));
          posAttr.setZ(v, vz * (1 + disp));
        }
      }
      burdenGeo.computeVertexNormals();
      attachMesh(burdenGeo, burdenMat, furnaceGroup, false, false, true);

      // Loose top ore/coke rocks on top cone
      var lumpGeo = new THREE.DodecahedronGeometry(0.072, 1);
      var lumps = new THREE.InstancedMesh(lumpGeo, satinIronMat, 48);
      var lDummy = new THREE.Object3D();
      for (var l = 0; l < 48; l++) {
        var lr = 0.12 + Math.random() * 0.65;
        var la = Math.random() * Math.PI * 2;
        lDummy.position.set(Math.cos(la) * lr, 1.56 + (0.72 - lr) * 0.25, Math.sin(la) * lr);
        lDummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        lDummy.scale.setScalar(0.6 + Math.random() * 0.65);
        lDummy.updateMatrix();
        lumps.setMatrixAt(l, lDummy.matrix);
      }
      furnaceGroup.add(lumps);

      // Back/Side Reinforcing Steel Bands + Instanced Copper/Chrome Bolts
      var boltGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.048, 8);
      boltGeo.rotateX(Math.PI / 2);
      var boltTransforms = [];

      [
        { r: 1.75, y: -0.32 },
        { r: 1.50, y: 0.56 },
        { r: 1.26, y: 1.44 }
      ].forEach(function(b) {
        var bandGeo = new THREE.TorusGeometry(b.r, 0.046, 14, 48, phiLength);
        bandGeo.rotateZ(Math.PI * 0.90);
        bandGeo.rotateX(Math.PI / 2);
        var band = attachMesh(bandGeo, satinIronMat, furnaceGroup, true, false);
        band.position.y = b.y;

        for (var bi = 1; bi < 16; bi++) {
          var bAng = phiStart + (bi / 16) * phiLength;
          boltTransforms.push({
            x: Math.sin(bAng) * (b.r + 0.045),
            y: b.y,
            z: Math.cos(bAng) * (b.r + 0.045),
            ry: bAng
          });
        }
      });

      var bolts = new THREE.InstancedMesh(boltGeo, chromeMat, boltTransforms.length);
      var bDummy = new THREE.Object3D();
      boltTransforms.forEach(function(bt, idx) {
        bDummy.position.set(bt.x, bt.y, bt.z);
        bDummy.rotation.set(0, bt.ry, 0);
        bDummy.updateMatrix();
        bolts.setMatrixAt(idx, bDummy.matrix);
      });
      furnaceGroup.add(bolts);

      // 6 Heavy Support Columns + 2 Rounded Service Catwalk Platforms
      for (var cIdx = 0; cIdx < 6; cIdx++) {
        var cAng = phiStart + 0.12 + (cIdx / 5) * (phiLength - 0.24);
        var col = attachMesh(drumGeometry(0.078, 2.52, 0.025, 16), satinIronMat, furnaceGroup, true, false);
        col.position.set(Math.sin(cAng) * 1.84, -2.44, Math.cos(cAng) * 1.84);
      }

      [
        { rIn: 1.38, rOut: 1.74, y: 0.95 },
        { rIn: 1.18, rOut: 1.52, y: 1.98 }
      ].forEach(function(plat) {
        var deck = attachMesh(
          new THREE.RingGeometry(plat.rIn, plat.rOut, 36, 1, phiStart - Math.PI / 2, phiLength),
          satinIronMat,
          furnaceGroup,
          false,
          false
        );
        deck.rotation.x = -Math.PI / 2;
        deck.position.y = plat.y;

        var railGeo = new THREE.TorusGeometry(plat.rOut, 0.018, 10, 36, phiLength);
        railGeo.rotateZ(Math.PI * 0.90);
        railGeo.rotateX(Math.PI / 2);
        var rail = attachMesh(railGeo, copperMat, furnaceGroup, false, false);
        rail.position.y = plat.y + 0.22;

        for (var pIdx = 0; pIdx <= 10; pIdx++) {
          var pAng = phiStart + (pIdx / 10) * phiLength;
          var post = attachMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), satinIronMat, furnaceGroup, false, false);
          post.position.set(Math.sin(pAng) * plat.rOut, plat.y + 0.11, Math.cos(pAng) * plat.rOut);
        }
      });

      // Hot-Blast Bustle Pipe + Chrome Collar Clamps + 8 Copper-Nose Tuyeres
      var bustle = attachMesh(new THREE.TorusGeometry(1.94, 0.145, 20, 56), armorMat, furnaceGroup, true, false);
      bustle.rotation.x = Math.PI / 2;
      bustle.position.y = -0.64;

      for (var fl = 0; fl < 12; fl++) {
        var flAng = (fl / 12) * Math.PI * 2;
        var collar = attachMesh(new THREE.TorusGeometry(0.165, 0.024, 10, 18), chromeMat, furnaceGroup, false, false);
        collar.position.set(Math.sin(flAng) * 1.94, -0.64, Math.cos(flAng) * 1.94);
        collar.rotation.y = flAng + Math.PI / 2;
      }

      for (var tIdx = 0; tIdx < 8; tIdx++) {
        var tAng = phiStart + 0.18 + (tIdx / 7) * (phiLength - 0.36);
        var sx = Math.sin(tAng);
        var sz = Math.cos(tAng);
        var tCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 1.94, -0.74, sz * 1.94),
          new THREE.Vector3(sx * 1.96, -1.04, sz * 1.96),
          new THREE.Vector3(sx * 1.44, -1.16, sz * 1.44)
        ]);
        attachMesh(new THREE.TubeGeometry(tCurve, 14, 0.056, 12, false), armorMat, furnaceGroup, false, false);

        var nose = attachMesh(new THREE.CylinderGeometry(0.044, 0.070, 0.24, 14), copperMat, furnaceGroup, false, false);
        nose.position.set(sx * 1.32, -1.16, sz * 1.32);
        nose.rotation.z = -sx * (Math.PI / 2);
        nose.rotation.x = sz * (Math.PI / 2);
      }

      // Iron Tapping Runner + Pouring Liquid Metal Cascade + Beveled Hot-Metal Ladle
      var ironRunner = attachMesh(new THREE.BoxGeometry(1.16, 0.15, 0.30), satinIronMat, furnaceGroup, true, true);
      ironRunner.position.set(-1.62, -1.94, 0.32);
      ironRunner.rotation.z = 0.13;

      var ironFlowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.08, -1.82, 0.32),
        new THREE.Vector3(-1.72, -1.87, 0.32),
        new THREE.Vector3(-2.18, -1.93, 0.32),
        new THREE.Vector3(-2.36, -2.07, 0.32),
        new THREE.Vector3(-2.46, -2.30, 0.32)
      ]);
      attachMesh(new THREE.TubeGeometry(ironFlowCurve, 32, 0.062, 14, false), ironFlowMat, furnaceGroup, false, false, true);

      // Chamfered Hot-Metal Ladle seated smoothly on the turntable
      var ladleGroup = new THREE.Group();
      ladleGroup.position.set(-2.52, -2.44, 0.32);
      furnaceGroup.add(ladleGroup);

      var ladlePts = [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.36, 0.0),
        new THREE.Vector2(0.41, 0.05),
        new THREE.Vector2(0.47, 0.58),
        new THREE.Vector2(0.44, 0.62),
        new THREE.Vector2(0.41, 0.58),
        new THREE.Vector2(0.36, 0.08)
      ];
      attachMesh(new THREE.LatheGeometry(ladlePts, 36), armorMat, ladleGroup, true, true);

      var ladleRim = attachMesh(new THREE.TorusGeometry(0.46, 0.036, 12, 36), chromeMat, ladleGroup, false, false);
      ladleRim.rotation.x = Math.PI / 2;
      ladleRim.position.y = 0.60;

      // Ladle side trunnion pins
      [-0.50, 0.50].forEach(function(zPin) {
        var pin = attachMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14), copperMat, ladleGroup, false, false);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(0, 0.36, zPin);
      });

      var ladlePool = attachMesh(drumGeometry(0.42, 0.16, 0.04, 32), ladlePoolMat, ladleGroup, false, false, true);
      ladlePool.position.y = 0.38;

      // Slag Runner (right)
      var slagRunner = attachMesh(new THREE.BoxGeometry(0.95, 0.14, 0.24), satinIronMat, furnaceGroup, true, true);
      slagRunner.position.set(1.56, -1.62, 0.20);
      slagRunner.rotation.z = -0.14;

      var slagFlowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.12, -1.54, 0.20),
        new THREE.Vector3(1.92, -1.65, 0.20),
        new THREE.Vector3(2.10, -1.94, 0.20)
      ]);
      attachMesh(new THREE.TubeGeometry(slagFlowCurve, 20, 0.046, 10, false), slagFlowMat, furnaceGroup, false, false, true);

      // Chamfered McKee Charging Apparatus + Gas Uptakes + Lattice Skip Bridge
      var hopperPts = [
        new THREE.Vector2(0.52, 2.26),
        new THREE.Vector2(0.94, 2.74),
        new THREE.Vector2(0.96, 2.82),
        new THREE.Vector2(0.90, 2.86),
        new THREE.Vector2(0.50, 2.32)
      ];
      attachMesh(new THREE.LatheGeometry(hopperPts, 40), armorMat, furnaceGroup, true, false);

      var hopperRim = attachMesh(new THREE.TorusGeometry(0.94, 0.032, 10, 40), chromeMat, furnaceGroup, false, false);
      hopperRim.rotation.x = Math.PI / 2;
      hopperRim.position.y = 2.82;

      var smallBell = attachMesh(new THREE.ConeGeometry(0.46, 0.28, 32), satinIronMat, furnaceGroup, false, false);
      smallBell.position.y = 2.86;
      var bigBell = attachMesh(new THREE.ConeGeometry(0.66, 0.36, 36), satinIronMat, furnaceGroup, false, false);
      bigBell.position.y = 2.02;

      var bellRod = attachMesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 14), chromeMat, furnaceGroup, false, false);
      bellRod.position.y = 2.75;

      [-0.45, 0.45].forEach(function(zDir) {
        var pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.68, 2.24, zDir * 0.45),
          new THREE.Vector3(-0.88, 2.95, zDir * 0.22),
          new THREE.Vector3(-0.55, 3.22, 0),
          new THREE.Vector3(-1.35, 2.55, -0.35)
        ]);
        attachMesh(new THREE.TubeGeometry(pipeCurve, 22, 0.11, 12, false), armorMat, furnaceGroup, false, false);
      });

      // Lattice Truss Skip Bridge
      var bridgeGroup = new THREE.Group();
      furnaceGroup.add(bridgeGroup);
      [-0.24, 0.24].forEach(function(zOff) {
        var rail = attachMesh(new THREE.BoxGeometry(3.6, 0.07, 0.07), satinIronMat, bridgeGroup, true, false);
        rail.position.set(1.98, 1.48, zOff - 0.18);
        rail.rotation.z = 0.88;
      });
      for (var br = 0; br < 7; br++) {
        var tBr = -1.35 + br * 0.45;
        var strut = attachMesh(new THREE.BoxGeometry(0.04, 0.04, 0.52), satinIronMat, bridgeGroup, false, false);
        strut.position.set(1.98 + Math.cos(0.88) * tBr, 1.48 + Math.sin(0.88) * tBr, -0.18);
      }
      var skipCar = attachMesh(new THREE.BoxGeometry(0.46, 0.30, 0.40), armorMat, bridgeGroup, true, false);
      skipCar.position.set(1.36, 2.22, -0.18);
      skipCar.rotation.z = 0.88;

      // Soft Additive Bloom Glow Sprites (Hearth + Pouring Ladle)
      var bloomTex = makeGlowSpriteTexture('rgba(255, 200, 120, 0.58)', 'rgba(255, 88, 16, 0.20)');
      var hearthBloom = new THREE.Sprite(new THREE.SpriteMaterial({
        map: bloomTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.65
      }));
      hearthBloom.position.set(0, -1.78, 0.62);
      hearthBloom.scale.set(3.2, 2.0, 1);
      furnaceGroup.add(hearthBloom);

      var ladleBloom = new THREE.Sprite(new THREE.SpriteMaterial({
        map: bloomTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.60
      }));
      ladleBloom.position.set(-2.50, -1.96, 0.40);
      ladleBloom.scale.set(2.1, 1.5, 1);
      furnaceGroup.add(ladleBloom);

      // 220 Instanced Sparks (Shaft Embers + Ladle Splash + Molten Bosh Droplets)
      var sparkCount = 220;
      var sparkGeo = new THREE.SphereGeometry(0.028, 6, 6);
      var sparkMat = new THREE.MeshBasicMaterial({
        color: 0xffc870, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92
      });
      var sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
      var sparkData = [];
      var sDummy = new THREE.Object3D();
      for (var si = 0; si < sparkCount; si++) {
        var isLadle = si >= 145;
        sparkData.push({
          isLadle: isLadle,
          angle: Math.random() * Math.PI * 2,
          radius: isLadle ? (0.04 + Math.random() * 0.32) : (0.14 + Math.random() * 0.78),
          x: -2.48,
          y: isLadle ? (-1.92 + Math.random() * 0.50) : (-1.65 + Math.random() * 3.15),
          z: 0.32,
          vx: isLadle ? ((Math.random() - 0.5) * 0.85) : 0,
          vy: isLadle ? (0.72 + Math.random() * 1.1) : (0.45 + Math.random() * 0.92),
          vz: isLadle ? ((Math.random() - 0.5) * 0.85) : 0,
          scale: 0.55 + Math.random() * 0.8
        });
      }
      furnaceGroup.add(sparks);

      // 22 Soft Rising Heat/Steam Plumes
      var smokeTex = makeGlowSpriteTexture('rgba(205, 198, 192, 0.12)', 'rgba(130, 128, 126, 0.04)');
      var smokeSprites = [];
      for (var sm = 0; sm < 22; sm++) {
        var spMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.3 });
        var sp = new THREE.Sprite(spMat);
        var atTop = sm < 11;
        sp.userData = {
          baseX: atTop ? (Math.random() - 0.5) * 0.5 : (-2.52 + (Math.random() - 0.5) * 0.35),
          baseY: atTop ? 2.86 : -1.85,
          baseZ: atTop ? 0 : 0.32,
          progress: Math.random(),
          speed: 0.15 + Math.random() * 0.14
        };
        furnaceGroup.add(sp);
        smokeSprites.push(sp);
      }

      // 3D Anchors for CAD Callouts
      var anchors = {
        'pin-charger': new THREE.Vector3(-1.05, 2.78, 0.25),
        'pin-top':     new THREE.Vector3(1.18, 1.82, 0.48),
        'pin-shaft':   new THREE.Vector3(-1.32, 0.45, 0.65),
        'pin-tuyeres': new THREE.Vector3(1.94, -0.68, 0.65),
        'pin-spouts':  new THREE.Vector3(-2.48, -1.90, 0.35),
        'pin-hearth':  new THREE.Vector3(1.25, -1.80, 0.72)
      };

      var state = {
        paused: !!opts.initialPaused,
        viewMode: 'solid',
        zoneKey: '2000',
        targetRotY: -0.22,
        currentRotY: -0.22,
        targetRotX: 0.11,
        currentRotX: 0.11,
        targetCamY: ZONE_CONFIG['2000'].camY,
        currentCamY: ZONE_CONFIG['2000'].camY,
        targetLookY: ZONE_CONFIG['2000'].lookY,
        currentLookY: ZONE_CONFIG['2000'].lookY,
        targetDist: ZONE_CONFIG['2000'].dist,
        currentDist: ZONE_CONFIG['2000'].dist,
        targetLookX: 0,
        currentLookX: 0,
        dragging: false,
        lastX: 0,
        lastY: 0
      };

      canvas.addEventListener('pointerdown', function(e) {
        state.dragging = true;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', function(e) {
        if (!state.dragging) return;
        var dx = e.clientX - state.lastX;
        var dy = e.clientY - state.lastY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        state.targetRotY += dx * 0.0085;
        state.targetRotX = Math.max(-0.22, Math.min(0.46, state.targetRotX + dy * 0.005));
      });
      canvas.addEventListener('pointerup', function() { state.dragging = false; });
      canvas.addEventListener('pointercancel', function() { state.dragging = false; });
      canvas.addEventListener('wheel', function(e) {
        e.preventDefault();
        state.targetDist = Math.max(5.5, Math.min(12.4, state.targetDist + e.deltaY * 0.004));
      }, { passive: false });

      function resize() {
        var w = container.clientWidth;
        var h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        state.targetLookX = w >= 1024 ? -0.95 : (w < 640 ? -0.45 : -0.25);
        camera.updateProjectionMatrix();
      }
      window.addEventListener('resize', resize);
      resize();
      state.currentLookX = state.targetLookX;

      var projVec = new THREE.Vector3();
      function updateProjectedCallouts() {
        var w = container.clientWidth;
        var h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        furnaceGroup.updateMatrixWorld();
        var activePinId = ZONE_CONFIG[state.zoneKey].pinId;
        var padX = Math.min(114, w * 0.24);
        var minY = 82;
        var maxY = Math.max(minY + 40, h - 124);

        var items = [];
        Object.keys(anchors).forEach(function(id) {
          var el = calloutEls[id];
          if (!el) return;
          projVec.copy(anchors[id]).applyMatrix4(furnaceGroup.matrixWorld).project(camera);
          var px = (projVec.x * 0.5 + 0.5) * w;
          var py = (-projVec.y * 0.5 + 0.5) * h;
          items.push({
            id: id,
            el: el,
            x: Math.max(padX, Math.min(w - padX, px)),
            y: Math.max(minY, Math.min(maxY, py))
          });
        });

        items.sort(function(a, b) { return a.y - b.y; });
        for (var i = 1; i < items.length; i++) {
          for (var j = 0; j < i; j++) {
            if (Math.abs(items[i].x - items[j].x) < 172 && items[i].y - items[j].y < 36) {
              items[i].y = Math.min(maxY, items[j].y + 38);
            }
          }
        }
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          it.el.style.left = it.x.toFixed(1) + 'px';
          it.el.style.top = it.y.toFixed(1) + 'px';
          it.el.setAttribute('data-active', it.id === activePinId ? 'true' : 'false');
        }
      }

      var clock = new THREE.Clock();
      var shaderClock = 0;
      function tick() {
        requestAnimationFrame(tick);
        var dt = Math.min(clock.getDelta(), 0.05);
        if (!state.paused) {
          shaderClock += dt;
          if (!state.dragging) {
            state.targetRotY += dt * 0.11;
          }
        }

        state.currentRotY += (state.targetRotY - state.currentRotY) * 0.08;
        state.currentRotX += (state.targetRotX - state.currentRotX) * 0.08;
        furnaceGroup.rotation.y = state.currentRotY;
        furnaceGroup.rotation.x = state.currentRotX;

        state.currentCamY += (state.targetCamY - state.currentCamY) * 0.06;
        state.currentLookY += (state.targetLookY - state.currentLookY) * 0.06;
        state.currentLookX += (state.targetLookX - state.currentLookX) * 0.06;
        state.currentDist += (state.targetDist - state.currentDist) * 0.06;

        var isMobile = container.clientWidth < 640;
        var mobileZoomScale = isMobile ? 1.54 : 1.0;
        var mobileYOffset = isMobile ? 0.50 : 0.0;
        camera.position.set(state.currentLookX * 0.35, state.currentCamY + mobileYOffset, state.currentDist * mobileZoomScale);
        camera.lookAt(state.currentLookX, state.currentLookY + mobileYOffset, 0);

        var zCfg = ZONE_CONFIG[state.zoneKey];
        var isCad = state.viewMode === 'cad';
        var solidFactor = isCad ? 0.14 : 1.0;
        var targetLineOp = isCad ? 0.90 : 0.0;

        for (var m = 0; m < solidMaterials.length; m++) {
          var mat = solidMaterials[m];
          var targetOp = mat.userData.baseOpacity * solidFactor;
          mat.opacity += (targetOp - mat.opacity) * 0.12;
          var shouldBeTrans = isCad || mat.opacity < 0.98;
          if (mat.transparent !== shouldBeTrans) {
            mat.transparent = shouldBeTrans;
            mat.needsUpdate = true;
          }
        }
        cadLineMat.opacity += (targetLineOp - cadLineMat.opacity) * 0.12;

        // Update GLSL uniforms
        liquidIronPoolMat.uniforms.uTime.value = shaderClock;
        liquidIronPoolMat.uniforms.uHeat.value += (zCfg.heat - liquidIronPoolMat.uniforms.uHeat.value) * 0.06;
        liquidSlagPoolMat.uniforms.uTime.value = shaderClock;
        ladlePoolMat.uniforms.uTime.value = shaderClock;
        ironFlowMat.uniforms.uTime.value = shaderClock;
        slagFlowMat.uniforms.uTime.value = shaderClock;
        burdenMat.uniforms.uTime.value = shaderClock;
        burdenMat.uniforms.uFocusY.value += (zCfg.focusY - burdenMat.uniforms.uFocusY.value) * 0.08;

        var shaderOpTarget = isCad ? 0.25 : 1.0;
        for (var smIdx = 0; smIdx < shaderMaterials.length; smIdx++) {
          shaderMaterials[smIdx].uniforms.uOpacity.value += (shaderOpTarget - shaderMaterials[smIdx].uniforms.uOpacity.value) * 0.12;
        }

        // Dynamic lights & volumetric bloom
        var flicker = state.paused ? 1 : (0.92 + Math.sin(shaderClock * 4.2) * 0.10);
        hearthLight.intensity = 3.8 * zCfg.heat * flicker * (isCad ? 0.24 : 1.0);
        ladleLight.intensity = 2.6 * flicker * (isCad ? 0.20 : 1.0);
        hearthBloom.material.opacity = (isCad ? 0.05 : 0.62) * flicker;
        ladleBloom.material.opacity = (isCad ? 0.05 : 0.56) * flicker;
        sparkMat.opacity = isCad ? 0.06 : 0.92;

        // Sparks (shaft embers + ladle splash)
        for (var i = 0; i < sparkCount; i++) {
          var sp = sparkData[i];
          if (!state.paused) {
            if (sp.isLadle) {
              sp.y += sp.vy * dt;
              sp.vy -= 2.3 * dt;
              sp.x += sp.vx * dt;
              sp.z += sp.vz * dt;
              if (sp.y < -1.96) {
                sp.x = -2.48 + (Math.random() - 0.5) * 0.16;
                sp.y = -1.92;
                sp.z = 0.32 + (Math.random() - 0.5) * 0.16;
                sp.vx = (Math.random() - 0.5) * 0.88;
                sp.vy = 0.72 + Math.random() * 1.1;
                sp.vz = (Math.random() - 0.5) * 0.88;
              }
            } else {
              sp.y += sp.vy * dt;
              sp.angle += dt * 0.65;
              if (sp.y > 1.75) sp.y = -1.65;
            }
          }
          if (sp.isLadle) {
            sDummy.position.set(sp.x, sp.y, sp.z);
          } else {
            sDummy.position.set(Math.cos(sp.angle) * sp.radius, sp.y, Math.sin(sp.angle) * sp.radius);
          }
          var sScale = isCad ? 0.01 : sp.scale;
          sDummy.scale.set(sScale * 0.8, sScale * 1.9, sScale * 0.8);
          sDummy.updateMatrix();
          sparks.setMatrixAt(i, sDummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;

        // Soft heat plumes
        for (var p = 0; p < smokeSprites.length; p++) {
          var sm = smokeSprites[p];
          var ud = sm.userData;
          if (!state.paused) {
            ud.progress += ud.speed * dt;
            if (ud.progress > 1) ud.progress = 0;
          }
          sm.position.set(ud.baseX + Math.sin(ud.progress * 4.0) * 0.12, ud.baseY + ud.progress * 1.35, ud.baseZ);
          var sc = 0.55 + ud.progress * 1.15;
          sm.scale.set(sc, sc, 1);
          sm.material.opacity = isCad ? 0.0 : Math.sin(ud.progress * Math.PI) * 0.30;
        }

        updateProjectedCallouts();
        renderer.render(scene, camera);
      }
      tick();

      return {
        setZone: function(zoneKey) {
          if (!ZONE_CONFIG[zoneKey]) return;
          state.zoneKey = zoneKey;
          state.targetCamY = ZONE_CONFIG[zoneKey].camY;
          state.targetLookY = ZONE_CONFIG[zoneKey].lookY;
          state.targetDist = ZONE_CONFIG[zoneKey].dist;
        },
        setViewMode: function(mode) {
          state.viewMode = mode === 'cad' ? 'cad' : 'solid';
        },
        setPaused: function(paused) {
          state.paused = !!paused;
        },
        resetView: function() {
          state.zoneKey = '2000';
          state.targetRotY = -0.22;
          state.targetRotX = 0.11;
          state.targetCamY = ZONE_CONFIG['2000'].camY;
          state.targetLookY = ZONE_CONFIG['2000'].lookY;
          state.targetDist = ZONE_CONFIG['2000'].dist;
        }
      };
    }
  };

  global.BlastFurnaceHero = BlastFurnaceHero;
})(window);
