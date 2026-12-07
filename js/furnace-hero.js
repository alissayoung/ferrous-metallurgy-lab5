(function(global) {
  'use strict';

  var ZONE_CONFIG = {
    '200':  { camY: 1.75, lookY: 1.35, dist: 7.8, focusY: 1.35, heat: 0.72, pinId: 'pin-top' },
    '600':  { camY: 0.95, lookY: 0.65, dist: 8.2, focusY: 0.65, heat: 0.85, pinId: 'pin-shaft' },
    '900':  { camY: 0.35, lookY: 0.12, dist: 8.6, focusY: 0.05, heat: 0.95, pinId: 'pin-shaft' },
    '1500': { camY: -0.35, lookY: -0.65, dist: 8.0, focusY: -0.95, heat: 1.12, pinId: 'pin-tuyeres' },
    '2000': { camY: 0.18, lookY: 0.14, dist: 10.1, focusY: -1.75, heat: 1.25, pinId: 'pin-hearth' }
  };

  // 1. Procedural Foundry Hall Environment Map (overhead cool skylights + warm molten bounce below)
  function createFoundryEnvMap(renderer) {
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    var ctx = c.getContext('2d');

    var sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0.0, '#10151f');
    sky.addColorStop(0.28, '#263447');
    sky.addColorStop(0.50, '#12151c');
    sky.addColorStop(0.74, '#361608');
    sky.addColorStop(1.0, '#802d08');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);

    // Overhead cool industrial skylight strips
    ctx.fillStyle = 'rgba(210, 232, 255, 0.85)';
    [90, 320, 580, 820].forEach(function(x) {
      ctx.fillRect(x, 42, 115, 28);
    });

    // Warm furnace pit bounce lights on lower hemisphere
    var g1 = ctx.createRadialGradient(512, 415, 20, 512, 415, 240);
    g1.addColorStop(0, 'rgba(255, 165, 64, 0.95)');
    g1.addColorStop(0.5, 'rgba(255, 84, 16, 0.45)');
    g1.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(240, 260, 540, 252);

    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    var pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    var rt = pmrem.fromEquirectangular(tex);
    tex.dispose();
    pmrem.dispose();
    return rt.texture;
  }

  // 2. High-Resolution Riveted & Weathered Steel Armor PBR Maps
  function makeSteelArmorMaps() {
    var size = 512;
    var cDiff = document.createElement('canvas');
    var cBump = document.createElement('canvas');
    var cRough = document.createElement('canvas');
    cDiff.width = cBump.width = cRough.width = size;
    cDiff.height = cBump.height = cRough.height = size;

    var d = cDiff.getContext('2d');
    var b = cBump.getContext('2d');
    var r = cRough.getContext('2d');

    d.fillStyle = '#2c333f';
    d.fillRect(0, 0, size, size);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, size, size);
    r.fillStyle = '#6e6e6e';
    r.fillRect(0, 0, size, size);

    // Steel plate panels with subtle tonal & roughness variation
    var rows = 4;
    var cols = 4;
    var pw = size / cols;
    var ph = size / rows;

    for (var row = 0; row < rows; row++) {
      var shift = (row % 2) * (pw * 0.5);
      for (var col = -1; col <= cols; col++) {
        var x = col * pw + shift;
        var y = row * ph;
        var tone = 38 + ((row * 19 + col * 31) % 18);
        d.fillStyle = 'rgb(' + tone + ',' + (tone + 6) + ',' + (tone + 15) + ')';
        d.fillRect(x + 2, y + 2, pw - 4, ph - 4);

        var rVal = 88 + ((row * 23 + col * 13) % 52);
        r.fillStyle = 'rgb(' + rVal + ',' + rVal + ',' + rVal + ')';
        r.fillRect(x + 2, y + 2, pw - 4, ph - 4);

        // Recessed weld seams
        d.strokeStyle = '#181c24';
        d.lineWidth = 3;
        d.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
        b.strokeStyle = '#383838';
        b.lineWidth = 3;
        b.strokeRect(x + 1, y + 1, pw - 2, ph - 2);

        // Raised rivet rows along plate borders
        for (var rx = x + 12; rx < x + pw - 8; rx += 18) {
          [y + 8, y + ph - 8].forEach(function(ry) {
            d.fillStyle = '#4f5866';
            d.beginPath(); d.arc(rx, ry, 2.2, 0, Math.PI * 2); d.fill();
            b.fillStyle = '#e5e5e5';
            b.beginPath(); b.arc(rx, ry, 2.4, 0, Math.PI * 2); b.fill();
          });
        }
      }
    }

    // Fine metallic surface scratches & soot
    for (var s = 0; s < 260; s++) {
      var sx = (s * 73) % size;
      var sy = (s * 137) % size;
      var len = 10 + (s % 26);
      d.strokeStyle = s % 2 === 0 ? 'rgba(180,195,215,0.06)' : 'rgba(12,14,18,0.14)';
      d.lineWidth = 1;
      d.beginPath(); d.moveTo(sx, sy); d.lineTo(sx + len, sy + (s % 5) - 2); d.stroke();
      b.strokeStyle = 'rgba(220,220,220,0.08)';
      b.beginPath(); b.moveTo(sx, sy); b.lineTo(sx + len, sy + (s % 5) - 2); b.stroke();
    }

    var map = new THREE.CanvasTexture(cDiff);
    var bumpMap = new THREE.CanvasTexture(cBump);
    var roughnessMap = new THREE.CanvasTexture(cRough);
    [map, bumpMap, roughnessMap].forEach(function(t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 2);
    });
    return { map: map, bumpMap: bumpMap, roughnessMap: roughnessMap };
  }

  // 3. Incandescent Chamotte Firebrick PBR Maps
  function makeFirebrickMaps() {
    var size = 512;
    var cDiff = document.createElement('canvas');
    var cBump = document.createElement('canvas');
    var cEmis = document.createElement('canvas');
    cDiff.width = cBump.width = cEmis.width = size;
    cDiff.height = cBump.height = cEmis.height = size;

    var d = cDiff.getContext('2d');
    var b = cBump.getContext('2d');
    var e = cEmis.getContext('2d');

    d.fillStyle = '#2e160d';
    d.fillRect(0, 0, size, size);
    b.fillStyle = '#303030';
    b.fillRect(0, 0, size, size);
    e.fillStyle = '#000000';
    e.fillRect(0, 0, size, size);

    var rows = 28;
    var rowH = size / rows;
    var colW = 48;

    for (var row = 0; row < rows; row++) {
      var heatRatio = row / (rows - 1); // 0 top (cool), 1 bottom (hearth hot)
      var shift = (row % 2) * (colW * 0.5);
      for (var x = -colW; x < size + colW; x += colW) {
        var varShade = ((row * 17 + x * 11) % 24) - 12;
        var br = Math.min(255, Math.max(30, Math.round(78 + heatRatio * 75 + varShade)));
        var bg = Math.min(255, Math.max(15, Math.round(42 + heatRatio * 18 + varShade * 0.4)));
        var bb = Math.min(255, Math.max(10, Math.round(28 - heatRatio * 10)));

        d.fillStyle = 'rgb(' + br + ',' + bg + ',' + bb + ')';
        d.fillRect(x + shift + 2, row * rowH + 2, colW - 4, rowH - 4);

        var bTone = 155 + (varShade * 2);
        b.fillStyle = 'rgb(' + bTone + ',' + bTone + ',' + bTone + ')';
        b.fillRect(x + shift + 2, row * rowH + 2, colW - 4, rowH - 4);

        // Glowing hot mortar seams in lower shaft & hearth
        if (heatRatio > 0.42) {
          var glowA = Math.pow((heatRatio - 0.42) / 0.58, 1.5);
          e.strokeStyle = 'rgba(255, ' + Math.round(85 + glowA * 90) + ', 10, ' + (glowA * 0.78).toFixed(2) + ')';
          e.lineWidth = 2.2;
          e.strokeRect(x + shift + 1, row * rowH + 1, colW - 2, rowH - 2);
        }
      }
    }

    var map = new THREE.CanvasTexture(cDiff);
    var bumpMap = new THREE.CanvasTexture(cBump);
    var emissiveMap = new THREE.CanvasTexture(cEmis);
    [map, bumpMap, emissiveMap].forEach(function(t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(3, 1);
    });
    return { map: map, bumpMap: bumpMap, emissiveMap: emissiveMap };
  }

  function makeGlowSpriteTexture(innerColor, midColor) {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    g.addColorStop(0.0, innerColor);
    g.addColorStop(0.35, midColor);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  // 4. Custom GLSL Liquid Metal Surface Shader (Churning Blackbody Molten Pig Iron + Metallic Fresnel)
  function createLiquidMetalPoolMaterial(scaleFreq, speed) {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uHeat: { value: 1.2 },
        uOpacity: { value: 1.0 },
        uScale: { value: scaleFreq || 3.6 },
        uSpeed: { value: speed || 0.32 }
      },
      vertexShader: [
        'uniform float uTime;',
        'uniform float uSpeed;',
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWaveNormal;',
        'float waveHeight(vec2 p, float t) {',
        '  float h = sin(p.x * 5.2 + t * 2.1) * cos(p.y * 4.7 - t * 1.6) * 0.024;',
        '  h += sin(p.x * 11.4 - t * 3.1 + p.y * 8.3) * 0.011;',
        '  h += cos(length(p) * 9.0 - t * 2.6) * 0.010;',
        '  return h;',
        '}',
        'void main() {',
        '  vUv = uv;',
        '  vec3 pos = position;',
        '  float t = uTime * (uSpeed * 2.5);',
        '  float eps = 0.04;',
        '  float hC = waveHeight(pos.xz, t);',
        '  float hX = waveHeight(pos.xz + vec2(eps, 0.0), t);',
        '  float hZ = waveHeight(pos.xz + vec2(0.0, eps), t);',
        '  if (pos.y > 0.0) {',
        '    pos.y += hC;',
        '  }',
        '  vec3 localN = normalize(vec3(hC - hX, eps, hC - hZ));',
        '  vWaveNormal = normalize(mat3(modelMatrix) * mix(normal, localN, step(0.0, pos.y)));',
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
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWaveNormal;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0; float a = 0.5;',
        '  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);',
        '  for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.05; a *= 0.5; }',
        '  return v;',
        '}',
        'vec3 blackbody(float t) {',
        '  vec3 crust = vec3(0.14, 0.04, 0.02);',
        '  vec3 red = vec3(0.72, 0.09, 0.01);',
        '  vec3 orange = vec3(1.0, 0.34, 0.02);',
        '  vec3 gold = vec3(1.0, 0.78, 0.22);',
        '  vec3 hot = vec3(1.0, 0.97, 0.84);',
        '  vec3 c = mix(crust, red, smoothstep(0.10, 0.34, t));',
        '  c = mix(c, orange, smoothstep(0.34, 0.58, t));',
        '  c = mix(c, gold, smoothstep(0.58, 0.82, t));',
        '  return mix(c, hot, smoothstep(0.82, 1.05, t));',
        '}',
        'void main() {',
        '  vec2 p = vWorldPos.xz * uScale;',
        '  float t = uTime * uSpeed;',
        '  vec2 q = vec2(fbm(p + vec2(t * 0.6, -t * 0.4)), fbm(p + vec2(-t * 0.5, t * 0.7) + 4.3));',
        '  float f = fbm(p + q * 2.2 + vec2(t * 0.25));',
        '  float ridge = 1.0 - abs(f * 2.0 - 1.0);',
        '  float temp = clamp(mix(f, ridge, 0.48) * uHeat, 0.05, 1.15);',
        '  vec3 col = blackbody(temp);',
        '  vec3 N = normalize(vWaveNormal + vec3((q.x - 0.5) * 0.55, 0.0, (q.y - 0.5) * 0.55));',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
        '  vec3 sheen = mix(vec3(1.0, 0.58, 0.22), vec3(0.78, 0.88, 1.0), 0.25);',
        '  col += sheen * fresnel * (0.45 + 0.45 * temp);',
        '  gl_FragColor = vec4(col, uOpacity);',
        '}'
      ].join('\n')
    });
  }

  // 5. High-Speed Pouring Liquid Metal Stream Shader (for tapping runner & cascade into ladle)
  function createLiquidFlowMaterial(speed, isSlag) {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uSpeed: { value: speed || 2.1 },
        uIsSlag: { value: isSlag ? 1.0 : 0.0 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vNormalW;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vUv = uv;',
        '  vNormalW = normalize(mat3(modelMatrix) * normal);',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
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
        '  vec2 flowUv = vec2(vUv.x * 7.0 - uTime * uSpeed, vUv.y * 4.0);',
        '  float n1 = noise(flowUv);',
        '  float n2 = noise(flowUv * 2.4 + vec2(-uTime * uSpeed * 0.6, n1));',
        '  float streak = clamp(0.45 + n1 * 0.4 + n2 * 0.35 - vUv.x * 0.14, 0.0, 1.1);',
        '  vec3 coreIron = mix(vec3(1.0, 0.35, 0.02), vec3(1.0, 0.94, 0.72), smoothstep(0.45, 0.98, streak));',
        '  vec3 coreSlag = mix(vec3(0.42, 0.10, 0.02), vec3(0.96, 0.38, 0.04), smoothstep(0.35, 0.95, streak));',
        '  vec3 col = mix(coreIron, coreSlag, uIsSlag);',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  float fres = pow(1.0 - max(dot(normalize(vNormalW), V), 0.0), 2.5);',
        '  col += vec3(1.0, 0.76, 0.42) * fres * (1.0 - uIsSlag * 0.65) * 0.55;',
        '  gl_FragColor = vec4(col, uOpacity);',
        '}'
      ].join('\n')
    });
  }

  // 6. Sculpted Internal Thermal Burden Shader (Ore + Coke + Limestone -> Softening Bosh)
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
        '  float yNorm = clamp((1.65 - vLocalPos.y) / 3.15, 0.0, 1.0);',
        '  vec2 grainCoord = vec2(atan(vLocalPos.z, vLocalPos.x) * 4.5, vLocalPos.y * 6.5);',
        '  float rock = noise(grainCoord * 2.2) * 0.65 + noise(grainCoord * 5.8) * 0.35;',
        '  float strata = sin(vLocalPos.y * 14.0 + rock * 3.0) * 0.5 + 0.5;',
        '  vec3 coolOre = mix(vec3(0.17, 0.19, 0.22), vec3(0.32, 0.24, 0.20), strata);',
        '  vec3 redBed = mix(vec3(0.28, 0.09, 0.04), vec3(0.88, 0.24, 0.02), rock);',
        '  vec3 hotBosh = mix(vec3(0.75, 0.20, 0.02), vec3(1.0, 0.68, 0.16), smoothstep(0.35, 0.9, rock));',
        '  vec3 col = mix(coolOre, redBed, smoothstep(0.18, 0.55, yNorm));',
        '  col = mix(col, hotBosh, smoothstep(0.55, 0.96, yNorm));',
        '  float emberCrack = smoothstep(0.62, 0.95, rock) * smoothstep(0.15, 0.9, yNorm);',
        '  float pulse = 0.85 + 0.15 * sin(uTime * 2.8 + vLocalPos.y * 4.0);',
        '  col += vec3(1.0, 0.45, 0.05) * emberCrack * 0.7 * pulse;',
        '  float focusBand = exp(-pow((vLocalPos.y - uFocusY) * 1.45, 2.0));',
        '  col += vec3(1.0, 0.52, 0.12) * focusBand * 0.28;',
        '  vec3 L = normalize(vec3(0.4, 0.7, 0.8));',
        '  float diff = 0.45 + 0.55 * max(dot(normalize(vNormalW), L), 0.0);',
        '  col *= mix(diff, 1.0, smoothstep(0.35, 0.9, yNorm));',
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
      renderer.toneMappingExposure = 1.18;

      var scene = new THREE.Scene();
      scene.environment = createFoundryEnvMap(renderer);

      var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0.55, -0.15, 9.2);

      // Lighting: cool foundry overhead + warm hearth under-glow + molten rim
      var hemi = new THREE.HemisphereLight(0xb8d4f5, 0x3b1808, 0.72);
      scene.add(hemi);

      var keyLight = new THREE.DirectionalLight(0xeef4ff, 1.55);
      keyLight.position.set(5.5, 8.2, 6.4);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      scene.add(keyLight);

      var rimLight = new THREE.DirectionalLight(0x6e9eff, 0.85);
      rimLight.position.set(-6.2, 3.8, -5.0);
      scene.add(rimLight);

      var hearthLight = new THREE.PointLight(0xff5a00, 4.2, 10.5);
      hearthLight.position.set(0, -1.55, 0.85);
      scene.add(hearthLight);

      var ladleLight = new THREE.PointLight(0xff7718, 2.8, 6.5);
      ladleLight.position.set(-2.55, -2.0, 0.65);
      scene.add(ladleLight);

      var furnaceGroup = new THREE.Group();
      scene.add(furnaceGroup);

      // Material tracker for CAD crossfade
      var solidMaterials = [];
      function trackMat(mat, baseOpacity) {
        mat.userData.baseOpacity = baseOpacity;
        mat.transparent = true;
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

      var armorMat = trackMat(new THREE.MeshStandardMaterial({
        map: steelMaps.map,
        bumpMap: steelMaps.bumpMap,
        bumpScale: 0.045,
        roughnessMap: steelMaps.roughnessMap,
        metalness: 0.88,
        roughness: 0.42,
        envMapIntensity: 1.35,
        side: THREE.DoubleSide
      }), 1.0);

      var darkIronMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1c212b,
        metalness: 0.86,
        roughness: 0.38,
        envMapIntensity: 1.25
      }), 1.0);

      var copperMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xc96f3b,
        metalness: 0.92,
        roughness: 0.24,
        envMapIntensity: 1.4
      }), 1.0);

      var brickMat = trackMat(new THREE.MeshStandardMaterial({
        map: brickMaps.map,
        bumpMap: brickMaps.bumpMap,
        bumpScale: 0.055,
        emissive: new THREE.Color(0xff5200),
        emissiveMap: brickMaps.emissiveMap,
        emissiveIntensity: 1.35,
        roughness: 0.88,
        metalness: 0.06,
        side: THREE.DoubleSide
      }), 1.0);

      var cutSteelMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x525c6b,
        metalness: 0.85,
        roughness: 0.3,
        side: THREE.DoubleSide
      }), 1.0);

      // Liquid Metal & Thermal Shaders
      var liquidIronPoolMat = createLiquidMetalPoolMaterial(3.4, 0.34);
      var liquidSlagPoolMat = createLiquidMetalPoolMaterial(2.6, 0.18);
      var ladlePoolMat = createLiquidMetalPoolMaterial(4.5, 0.46);
      var ironFlowMat = createLiquidFlowMaterial(2.4, false);
      var slagFlowMat = createLiquidFlowMaterial(1.15, true);
      var burdenMat = createThermalBurdenMaterial();
      shaderMaterials.push(liquidIronPoolMat, liquidSlagPoolMat, ladlePoolMat, ironFlowMat, slagFlowMat, burdenMat);

      // Cast-House Floor Deck & Plinth
      var floorShadowTex = makeGlowSpriteTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0.38)');
      var floorDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(11.5, 11.5),
        new THREE.MeshBasicMaterial({ map: floorShadowTex, transparent: true, depthWrite: false })
      );
      floorDisc.rotation.x = -Math.PI / 2;
      floorDisc.position.y = -2.44;
      furnaceGroup.add(floorDisc);

      var plinthLower = attachMesh(new THREE.CylinderGeometry(1.76, 1.92, 0.24, 12), darkIronMat, furnaceGroup, true, true);
      plinthLower.position.y = -2.32;
      var plinthUpper = attachMesh(new THREE.CylinderGeometry(1.54, 1.68, 0.22, 12), darkIronMat, furnaceGroup, true, true);
      plinthUpper.position.y = -2.10;

      // Triple-Layer Cutaway Furnace Wall (Outer Steel -> Copper Staves -> Inner Firebrick)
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

      // 3-layer cutaway end-cap strips sealing both open wall edges
      var steelCapGeo = buildCutCapGeometry(outerPts, stavePts);
      var staveCapGeo = buildCutCapGeometry(stavePts, innerPts);
      [phiStart, phiStart + phiLength].forEach(function(ang) {
        var rotY = ang - Math.PI / 2;
        var sCap = attachMesh(steelCapGeo, cutSteelMat, furnaceGroup, false, false);
        sCap.rotation.y = rotY;
        var bCap = attachMesh(staveCapGeo, brickMat, furnaceGroup, false, false);
        bCap.rotation.y = rotY;
      });

      // Liquid Metal Pool (2000 C) & Viscous Slag Layer in Hearth
      var ironPool = attachMesh(new THREE.CylinderGeometry(1.14, 1.14, 0.36, 48, 4), liquidIronPoolMat, furnaceGroup, false, false, true);
      ironPool.position.y = -1.82;

      var slagPool = attachMesh(new THREE.CylinderGeometry(1.17, 1.15, 0.16, 48, 3), liquidSlagPoolMat, furnaceGroup, false, false, true);
      slagPool.position.y = -1.56;

      // Sculpted Irregular Internal Burden Column (Ore + Coke + Limestone)
      var burdenPts = [
        new THREE.Vector2(0.01, -1.48),
        new THREE.Vector2(1.16, -1.48),
        new THREE.Vector2(1.32, -0.52),
        new THREE.Vector2(1.32, -0.08),
        new THREE.Vector2(0.84, 1.54),
        new THREE.Vector2(0.45, 1.66),
        new THREE.Vector2(0.01, 1.74)
      ];
      var burdenGeo = new THREE.LatheGeometry(burdenPts, 48);
      // Perturb vertices subtly to mimic rough granular burden strata
      var posAttr = burdenGeo.attributes.position;
      for (var v = 0; v < posAttr.count; v++) {
        var vx = posAttr.getX(v);
        var vy = posAttr.getY(v);
        var vz = posAttr.getZ(v);
        var rLen = Math.sqrt(vx * vx + vz * vz);
        if (rLen > 0.05 && vy > -1.42 && vy < 1.68) {
          var disp = (Math.sin(vy * 13.0 + vx * 5.0) * Math.cos(vz * 6.0 + vy * 8.0)) * 0.032;
          posAttr.setX(v, vx * (1 + disp));
          posAttr.setZ(v, vz * (1 + disp));
        }
      }
      burdenGeo.computeVertexNormals();
      attachMesh(burdenGeo, burdenMat, furnaceGroup, false, false, true);

      // Loose top ore/coke rocks on top cone
      var lumpGeo = new THREE.DodecahedronGeometry(0.075, 0);
      var lumps = new THREE.InstancedMesh(lumpGeo, darkIronMat, 48);
      var lDummy = new THREE.Object3D();
      for (var l = 0; l < 48; l++) {
        var lr = 0.12 + Math.random() * 0.65;
        var la = Math.random() * Math.PI * 2;
        lDummy.position.set(Math.cos(la) * lr, 1.56 + (0.72 - lr) * 0.25, Math.sin(la) * lr);
        lDummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        lDummy.scale.setScalar(0.6 + Math.random() * 0.7);
        lDummy.updateMatrix();
        lumps.setMatrixAt(l, lDummy.matrix);
      }
      furnaceGroup.add(lumps);

      // Back/Side Reinforcing Steel Bands + Instanced Hex Bolts
      var boltGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6);
      boltGeo.rotateX(Math.PI / 2);
      var boltTransforms = [];

      [
        { r: 1.75, y: -0.32 },
        { r: 1.50, y: 0.56 },
        { r: 1.26, y: 1.44 }
      ].forEach(function(b) {
        var bandGeo = new THREE.TorusGeometry(b.r, 0.048, 12, 48, phiLength);
        bandGeo.rotateZ(Math.PI * 0.90);
        bandGeo.rotateX(Math.PI / 2);
        var band = attachMesh(bandGeo, darkIronMat, furnaceGroup, true, false);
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

      var bolts = new THREE.InstancedMesh(boltGeo, copperMat, boltTransforms.length);
      var bDummy = new THREE.Object3D();
      boltTransforms.forEach(function(bt, idx) {
        bDummy.position.set(bt.x, bt.y, bt.z);
        bDummy.rotation.set(0, bt.ry, 0);
        bDummy.updateMatrix();
        bolts.setMatrixAt(idx, bDummy.matrix);
      });
      furnaceGroup.add(bolts);

      // External Superstructure: 6 Heavy Columns + Diagonal Braces + 2 Service Catwalk Platforms
      for (var cIdx = 0; cIdx < 6; cIdx++) {
        var cAng = phiStart + 0.12 + (cIdx / 5) * (phiLength - 0.24);
        var col = attachMesh(new THREE.CylinderGeometry(0.068, 0.085, 2.5, 10), darkIronMat, furnaceGroup, true, false);
        col.position.set(Math.sin(cAng) * 1.84, -1.16, Math.cos(cAng) * 1.84);
      }

      [
        { rIn: 1.38, rOut: 1.74, y: 0.95 },
        { rIn: 1.18, rOut: 1.52, y: 1.98 }
      ].forEach(function(plat) {
        var deck = attachMesh(
          new THREE.RingGeometry(plat.rIn, plat.rOut, 36, 1, phiStart - Math.PI / 2, phiLength),
          darkIronMat,
          furnaceGroup,
          false,
          false
        );
        deck.rotation.x = -Math.PI / 2;
        deck.position.y = plat.y;

        var railGeo = new THREE.TorusGeometry(plat.rOut, 0.018, 8, 36, phiLength);
        railGeo.rotateZ(Math.PI * 0.90);
        railGeo.rotateX(Math.PI / 2);
        var rail = attachMesh(railGeo, copperMat, furnaceGroup, false, false);
        rail.position.y = plat.y + 0.22;

        for (var pIdx = 0; pIdx <= 10; pIdx++) {
          var pAng = phiStart + (pIdx / 10) * phiLength;
          var post = attachMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 6), darkIronMat, furnaceGroup, false, false);
          post.position.set(Math.sin(pAng) * plat.rOut, plat.y + 0.11, Math.cos(pAng) * plat.rOut);
        }
      });

      // Segmented Hot-Blast Bustle Pipe + Collar Flanges + 8 Copper-Nose Tuyeres
      var bustle = attachMesh(new THREE.TorusGeometry(1.94, 0.14, 16, 52), armorMat, furnaceGroup, true, false);
      bustle.rotation.x = Math.PI / 2;
      bustle.position.y = -0.64;

      for (var fl = 0; fl < 12; fl++) {
        var flAng = (fl / 12) * Math.PI * 2;
        var collar = attachMesh(new THREE.TorusGeometry(0.16, 0.024, 8, 16), darkIronMat, furnaceGroup, false, false);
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
        attachMesh(new THREE.TubeGeometry(tCurve, 14, 0.056, 10, false), armorMat, furnaceGroup, false, false);

        var nose = attachMesh(new THREE.CylinderGeometry(0.042, 0.068, 0.24, 12), copperMat, furnaceGroup, false, false);
        nose.position.set(sx * 1.32, -1.16, sz * 1.32);
        nose.rotation.z = -sx * (Math.PI / 2);
        nose.rotation.x = sz * (Math.PI / 2);
      }

      // Iron Tapping Runner + Pouring Cascade + Hot-Metal Ladle (Чугуновозный ковш)
      var ironRunner = attachMesh(new THREE.BoxGeometry(1.15, 0.16, 0.30), darkIronMat, furnaceGroup, true, true);
      ironRunner.position.set(-1.62, -1.94, 0.32);
      ironRunner.rotation.z = 0.13;

      var ironFlowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.08, -1.82, 0.32),
        new THREE.Vector3(-1.72, -1.87, 0.32),
        new THREE.Vector3(-2.18, -1.93, 0.32),
        new THREE.Vector3(-2.36, -2.08, 0.32),
        new THREE.Vector3(-2.46, -2.35, 0.32)
      ]);
      attachMesh(new THREE.TubeGeometry(ironFlowCurve, 28, 0.058, 10, false), ironFlowMat, furnaceGroup, false, false, true);

      // Detailed Hot-Metal Ladle seated beside the furnace
      var ladleGroup = new THREE.Group();
      ladleGroup.position.set(-2.52, -2.38, 0.32);
      furnaceGroup.add(ladleGroup);

      attachMesh(new THREE.CylinderGeometry(0.46, 0.36, 0.62, 24, 1, true), armorMat, ladleGroup, true, true);
      var ladleRim = attachMesh(new THREE.TorusGeometry(0.47, 0.035, 8, 24), darkIronMat, ladleGroup, false, false);
      ladleRim.rotation.x = Math.PI / 2;
      ladleRim.position.y = 0.30;
      var ladleBase = attachMesh(new THREE.CylinderGeometry(0.38, 0.42, 0.14, 24), darkIronMat, ladleGroup, true, true);
      ladleBase.position.y = -0.32;
      var ladlePool = attachMesh(new THREE.CylinderGeometry(0.42, 0.40, 0.12, 24), ladlePoolMat, ladleGroup, false, false, true);
      ladlePool.position.y = 0.14;

      // Slag Runner (right)
      var slagRunner = attachMesh(new THREE.BoxGeometry(0.95, 0.14, 0.24), darkIronMat, furnaceGroup, true, true);
      slagRunner.position.set(1.56, -1.62, 0.20);
      slagRunner.rotation.z = -0.14;

      var slagFlowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.12, -1.52, 0.20),
        new THREE.Vector3(1.92, -1.63, 0.20),
        new THREE.Vector3(2.10, -1.90, 0.20)
      ]);
      attachMesh(new THREE.TubeGeometry(slagFlowCurve, 18, 0.044, 8, false), slagFlowMat, furnaceGroup, false, false, true);

      // McKee Charging Apparatus + 4 Gas Uptakes + Lattice Skip Bridge
      var hopper = attachMesh(new THREE.CylinderGeometry(0.96, 0.54, 0.56, 36), armorMat, furnaceGroup, true, false);
      hopper.position.y = 2.54;

      var smallBell = attachMesh(new THREE.ConeGeometry(0.46, 0.28, 28), darkIronMat, furnaceGroup, false, false);
      smallBell.position.y = 2.86;
      var bigBell = attachMesh(new THREE.ConeGeometry(0.66, 0.36, 32), darkIronMat, furnaceGroup, false, false);
      bigBell.position.y = 2.02;

      var bellRod = attachMesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 10), copperMat, furnaceGroup, false, false);
      bellRod.position.y = 2.75;

      // Bleeder gas uptake pipes
      [-0.45, 0.45].forEach(function(zDir) {
        var pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.68, 2.24, zDir * 0.45),
          new THREE.Vector3(-0.88, 2.95, zDir * 0.22),
          new THREE.Vector3(-0.55, 3.22, 0),
          new THREE.Vector3(-1.35, 2.55, -0.35)
        ]);
        attachMesh(new THREE.TubeGeometry(pipeCurve, 20, 0.11, 10, false), armorMat, furnaceGroup, false, false);
      });

      // Lattice Truss Skip Bridge (right side)
      var bridgeGroup = new THREE.Group();
      furnaceGroup.add(bridgeGroup);
      [-0.24, 0.24].forEach(function(zOff) {
        var rail = attachMesh(new THREE.BoxGeometry(3.6, 0.07, 0.07), darkIronMat, bridgeGroup, true, false);
        rail.position.set(1.98, 1.48, zOff - 0.18);
        rail.rotation.z = 0.88;
      });
      for (var br = 0; br < 7; br++) {
        var tBr = -1.35 + br * 0.45;
        var strut = attachMesh(new THREE.BoxGeometry(0.04, 0.04, 0.52), darkIronMat, bridgeGroup, false, false);
        strut.position.set(1.98 + Math.cos(0.88) * tBr, 1.48 + Math.sin(0.88) * tBr, -0.18);
      }
      var skipCar = attachMesh(new THREE.BoxGeometry(0.46, 0.30, 0.40), armorMat, bridgeGroup, true, false);
      skipCar.position.set(1.36, 2.22, -0.18);
      skipCar.rotation.z = 0.88;

      // Additive Volumetric Bloom Sprites (Hearth + Pouring Ladle)
      var bloomTex = makeGlowSpriteTexture('rgba(255, 195, 110, 0.65)', 'rgba(255, 85, 12, 0.22)');
      var hearthBloom = new THREE.Sprite(new THREE.SpriteMaterial({
        map: bloomTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.72
      }));
      hearthBloom.position.set(0, -1.72, 0.55);
      hearthBloom.scale.set(3.2, 2.1, 1);
      furnaceGroup.add(hearthBloom);

      var ladleBloom = new THREE.Sprite(new THREE.SpriteMaterial({
        map: bloomTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.65
      }));
      ladleBloom.position.set(-2.5, -2.08, 0.4);
      ladleBloom.scale.set(2.1, 1.5, 1);
      furnaceGroup.add(ladleBloom);

      // 220 Instanced Sparks (Shaft Embers + Ladle Splash Spray)
      var sparkCount = 220;
      var sparkGeo = new THREE.BoxGeometry(0.022, 0.085, 0.022);
      var sparkMat = new THREE.MeshBasicMaterial({
        color: 0xffc069, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92
      });
      var sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
      var sparkData = [];
      var sDummy = new THREE.Object3D();
      for (var si = 0; si < sparkCount; si++) {
        var isLadle = si >= 150;
        sparkData.push({
          isLadle: isLadle,
          angle: Math.random() * Math.PI * 2,
          radius: isLadle ? (0.04 + Math.random() * 0.35) : (0.14 + Math.random() * 0.78),
          y: isLadle ? (-2.18 + Math.random() * 0.55) : (-1.65 + Math.random() * 3.15),
          vx: isLadle ? ((Math.random() - 0.5) * 0.9) : 0,
          vy: isLadle ? (0.7 + Math.random() * 1.1) : (0.45 + Math.random() * 0.95),
          vz: isLadle ? ((Math.random() - 0.5) * 0.9) : 0,
          scale: 0.5 + Math.random() * 0.85
        });
      }
      furnaceGroup.add(sparks);

      // 30 Soft Rising Heat/Steam Plumes above Ladle & Top Charger
      var smokeTex = makeGlowSpriteTexture('rgba(205, 195, 185, 0.14)', 'rgba(130, 125, 120, 0.05)');
      var smokeSprites = [];
      for (var sm = 0; sm < 24; sm++) {
        var spMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.35 });
        var sp = new THREE.Sprite(spMat);
        var atTop = sm < 12;
        sp.userData = {
          baseX: atTop ? (Math.random() - 0.5) * 0.5 : (-2.52 + (Math.random() - 0.5) * 0.35),
          baseY: atTop ? 2.85 : -1.95,
          baseZ: atTop ? 0 : 0.32,
          progress: Math.random(),
          speed: 0.16 + Math.random() * 0.14
        };
        furnaceGroup.add(sp);
        smokeSprites.push(sp);
      }

      // 3D Anchors for CAD Callouts
      var anchors = {
        'pin-charger': new THREE.Vector3(-1.05, 2.75, 0.25),
        'pin-top':     new THREE.Vector3(1.18, 1.82, 0.48),
        'pin-shaft':   new THREE.Vector3(-1.32, 0.45, 0.65),
        'pin-tuyeres': new THREE.Vector3(1.94, -0.68, 0.65),
        'pin-spouts':  new THREE.Vector3(-2.48, -1.95, 0.35),
        'pin-hearth':  new THREE.Vector3(1.25, -1.78, 0.72)
      };

      var state = {
        paused: !!opts.initialPaused,
        viewMode: 'solid',
        zoneKey: '2000',
        targetRotY: -0.22,
        currentRotY: -0.22,
        targetRotX: 0.10,
        currentRotX: 0.10,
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
        state.targetRotX = Math.max(-0.24, Math.min(0.45, state.targetRotX + dy * 0.005));
      });
      canvas.addEventListener('pointerup', function() { state.dragging = false; });
      canvas.addEventListener('pointercancel', function() { state.dragging = false; });
      canvas.addEventListener('wheel', function(e) {
        e.preventDefault();
        state.targetDist = Math.max(5.4, Math.min(12.2, state.targetDist + e.deltaY * 0.004));
      }, { passive: false });

      function resize() {
        var w = container.clientWidth;
        var h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // On wide desktops, frame furnace right of the floating title; on narrow phones shift slightly right so ladle fits too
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
        var padX = Math.min(110, w * 0.24);
        var minY = 76;
        var maxY = Math.max(minY + 40, h - 118);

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
            if (Math.abs(items[i].x - items[j].x) < 168 && items[i].y - items[j].y < 34) {
              items[i].y = Math.min(maxY, items[j].y + 36);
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
        var mobileZoomScale = isMobile ? 1.52 : 1.0;
        var mobileYOffset = isMobile ? 0.52 : 0.0;
        camera.position.set(state.currentLookX * 0.35, state.currentCamY + mobileYOffset, state.currentDist * mobileZoomScale);
        camera.lookAt(state.currentLookX, state.currentLookY + mobileYOffset, 0);

        var zCfg = ZONE_CONFIG[state.zoneKey];
        var isCad = state.viewMode === 'cad';
        var solidFactor = isCad ? 0.14 : 1.0;
        var targetLineOp = isCad ? 0.90 : 0.0;

        for (var m = 0; m < solidMaterials.length; m++) {
          var mat = solidMaterials[m];
          mat.opacity += (mat.userData.baseOpacity * solidFactor - mat.opacity) * 0.12;
        }
        cadLineMat.opacity += (targetLineOp - cadLineMat.opacity) * 0.12;

        // Update GLSL liquid metal & burden uniforms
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
        var flicker = state.paused ? 1 : (0.9 + Math.sin(shaderClock * 4.2) * 0.12);
        hearthLight.intensity = 3.8 * zCfg.heat * flicker * (isCad ? 0.25 : 1.0);
        ladleLight.intensity = 2.6 * flicker * (isCad ? 0.2 : 1.0);
        hearthBloom.material.opacity = (isCad ? 0.06 : 0.65) * flicker;
        ladleBloom.material.opacity = (isCad ? 0.06 : 0.58) * flicker;
        sparkMat.opacity = isCad ? 0.08 : 0.92;

        // Sparks (shaft embers + ladle splash)
        for (var i = 0; i < sparkCount; i++) {
          var sp = sparkData[i];
          if (!state.paused) {
            if (sp.isLadle) {
              sp.y += sp.vy * dt;
              sp.vy -= 2.4 * dt;
              sp.x += sp.vx * dt;
              sp.z += sp.vz * dt;
              if (sp.y < -2.26) {
                sp.x = -2.48 + (Math.random() - 0.5) * 0.18;
                sp.y = -2.22;
                sp.z = 0.32 + (Math.random() - 0.5) * 0.18;
                sp.vx = (Math.random() - 0.5) * 0.95;
                sp.vy = 0.75 + Math.random() * 1.15;
                sp.vz = (Math.random() - 0.5) * 0.95;
              }
            } else {
              sp.y += sp.vy * dt;
              sp.angle += dt * 0.65;
              if (sp.y > 1.75) sp.y = -1.65;
            }
          }
          if (sp.isLadle) {
            sDummy.position.set(sp.x || -2.48, sp.y, sp.z || 0.32);
          } else {
            sDummy.position.set(Math.cos(sp.angle) * sp.radius, sp.y, Math.sin(sp.angle) * sp.radius);
          }
          sDummy.scale.setScalar(isCad ? 0.01 : sp.scale);
          sDummy.updateMatrix();
          sparks.setMatrixAt(i, sDummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;

        // Rising heat plumes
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
          sm.material.opacity = isCad ? 0.0 : Math.sin(ud.progress * Math.PI) * 0.34;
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
          state.targetRotX = 0.10;
          state.targetCamY = ZONE_CONFIG['2000'].camY;
          state.targetLookY = ZONE_CONFIG['2000'].lookY;
          state.targetDist = ZONE_CONFIG['2000'].dist;
        }
      };
    }
  };

  global.BlastFurnaceHero = BlastFurnaceHero;
})(window);
