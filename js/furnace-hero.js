(function(global) {
  'use strict';

  var ZONE_CONFIG = {
    '200':  { camY: 0.92, lookY: 0.58, topGlow: 0.55, midGlow: 0.45, boshGlow: 0.70, hearthGlow: 1.35, pinId: 'pin-top' },
    '600':  { camY: 0.62, lookY: 0.36, topGlow: 0.18, midGlow: 0.95, boshGlow: 0.85, hearthGlow: 1.40, pinId: 'pin-shaft' },
    '900':  { camY: 0.36, lookY: 0.16, topGlow: 0.12, midGlow: 1.30, boshGlow: 1.25, hearthGlow: 1.55, pinId: 'pin-shaft' },
    '1500': { camY: 0.08, lookY: -0.02, topGlow: 0.10, midGlow: 0.65, boshGlow: 1.85, hearthGlow: 1.90, pinId: 'pin-tuyeres' },
    '2000': { camY: -0.08, lookY: -0.14, topGlow: 0.10, midGlow: 0.55, boshGlow: 1.35, hearthGlow: 2.45, pinId: 'pin-hearth' }
  };

  function makeRefractoryTexture() {
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#44352d');
    grad.addColorStop(0.55, '#6b321d');
    grad.addColorStop(1, '#8c3112');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    var rows = 24;
    var rowH = 512 / rows;
    var colW = 64;
    for (var r = 0; r < rows; r++) {
      var shift = (r % 2) * 32;
      for (var x = -32; x < 512; x += colW) {
        var delta = ((r * 17 + x * 11) % 24) - 12;
        ctx.fillStyle = 'rgba(25, 12, 8, 0.28)';
        ctx.fillRect(x + shift, r * rowH, colW, 2);
        ctx.fillRect(x + shift, r * rowH, 2, rowH);
        ctx.fillStyle = delta > 0 ? 'rgba(255, 190, 140, 0.06)' : 'rgba(0, 0, 0, 0.08)';
        ctx.fillRect(x + shift + 3, r * rowH + 3, colW - 5, rowH - 5);
      }
    }

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 4);
    return tex;
  }

  function makeShadowDisc() {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    g.addColorStop(0.58, 'rgba(0, 0, 0, 0.25)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    var tex = new THREE.CanvasTexture(c);
    var disc = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 8.2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -2.42;
    return disc;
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
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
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
      var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0.35, -0.08, 9.6);

      var hemi = new THREE.HemisphereLight(0xdce6f5, 0x261208, 0.92);
      scene.add(hemi);

      var keyLight = new THREE.DirectionalLight(0xfff1de, 1.35);
      keyLight.position.set(5.2, 7.5, 6.2);
      keyLight.castShadow = true;
      scene.add(keyLight);

      var rimLight = new THREE.DirectionalLight(0x7da4ff, 0.6);
      rimLight.position.set(-5.8, 3.2, -5.2);
      scene.add(rimLight);

      var hearthLight = new THREE.PointLight(0xff5e00, 3.1, 9.0);
      hearthLight.position.set(0, -1.35, 0.55);
      scene.add(hearthLight);

      scene.add(makeShadowDisc());

      var furnaceGroup = new THREE.Group();
      scene.add(furnaceGroup);

      // Materials + CAD edge overlay material
      var solidMaterials = [];
      function trackMat(mat, baseOpacity) {
        mat.userData.baseOpacity = baseOpacity;
        mat.transparent = true;
        mat.opacity = baseOpacity;
        solidMaterials.push(mat);
        return mat;
      }

      var cadLineMat = new THREE.LineBasicMaterial({
        color: 0x60A5FA,
        transparent: true,
        opacity: 0
      });

      function attachMesh(geo, mat, parent, castShadow) {
        var m = new THREE.Mesh(geo, mat);
        if (castShadow) m.castShadow = true;
        var edges = new THREE.EdgesGeometry(geo, 22);
        var wire = new THREE.LineSegments(edges, cadLineMat);
        m.add(wire);
        parent.add(m);
        return m;
      }

      var shellMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x3b4252,
        metalness: 0.78,
        roughness: 0.34,
        side: THREE.DoubleSide
      }), 1.0);

      var darkSteelMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1f242d,
        metalness: 0.85,
        roughness: 0.42
      }), 1.0);

      var cutFaceMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x72584a,
        metalness: 0.25,
        roughness: 0.72,
        side: THREE.DoubleSide
      }), 1.0);

      var brickMat = trackMat(new THREE.MeshStandardMaterial({
        map: makeRefractoryTexture(),
        roughness: 0.88,
        metalness: 0.08,
        side: THREE.DoubleSide
      }), 1.0);

      var topBurdenMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x4b515c,
        roughness: 0.9,
        emissive: new THREE.Color(0xff4d00),
        emissiveIntensity: 0.14
      }), 1.0);

      var midBurdenMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x5c290f,
        roughness: 0.78,
        emissive: new THREE.Color(0xff5500),
        emissiveIntensity: 0.65
      }), 1.0);

      var boshBurdenMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x802a08,
        roughness: 0.55,
        emissive: new THREE.Color(0xff5e00),
        emissiveIntensity: 1.35
      }), 1.0);

      var slagMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xd9480f,
        roughness: 0.42,
        emissive: new THREE.Color(0xe8590c),
        emissiveIntensity: 1.25
      }), 1.0);

      var ironMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xff9a3c,
        roughness: 0.22,
        emissive: new THREE.Color(0xff6b1a),
        emissiveIntensity: 2.2
      }), 1.0);

      // Cutaway shell & lining (216 deg solid, 144 deg open front toward +Z)
      var phiStart = Math.PI * 0.40;
      var phiLength = Math.PI * 1.20;

      var outerPts = [
        new THREE.Vector2(1.48, -2.20),
        new THREE.Vector2(1.48, -1.18),
        new THREE.Vector2(1.68, -0.52),
        new THREE.Vector2(1.68, -0.10),
        new THREE.Vector2(1.14, 1.56),
        new THREE.Vector2(1.22, 2.04),
        new THREE.Vector2(0.88, 2.26)
      ];

      var innerPts = [
        new THREE.Vector2(1.16, -2.06),
        new THREE.Vector2(1.16, -1.18),
        new THREE.Vector2(1.36, -0.52),
        new THREE.Vector2(1.36, -0.10),
        new THREE.Vector2(0.86, 1.56),
        new THREE.Vector2(0.92, 1.98),
        new THREE.Vector2(0.76, 2.26)
      ];

      attachMesh(new THREE.LatheGeometry(outerPts, 48, phiStart, phiLength), shellMat, furnaceGroup, true);
      attachMesh(new THREE.LatheGeometry(innerPts, 48, phiStart, phiLength), brickMat, furnaceGroup, false);

      // Solid beveled cut-face end-caps sealing both wall seams
      var capGeo = buildCutCapGeometry(outerPts, innerPts);
      [phiStart, phiStart + phiLength].forEach(function(ang) {
        var cap = new THREE.Mesh(capGeo, cutFaceMat);
        cap.rotation.y = ang - Math.PI / 2;
        var capEdges = new THREE.EdgesGeometry(capGeo, 20);
        cap.add(new THREE.LineSegments(capEdges, cadLineMat));
        furnaceGroup.add(cap);
      });

      // Stepped foundation plinth (лещадь)
      var plinth = attachMesh(new THREE.CylinderGeometry(1.52, 1.66, 0.36, 8), darkSteelMat, furnaceGroup, true);
      plinth.position.y = -2.22;

      // Molten pig iron pool & slag layer inside hearth
      var ironPool = attachMesh(new THREE.CylinderGeometry(1.14, 1.14, 0.42, 36), ironMat, furnaceGroup, false);
      ironPool.position.y = -1.84;

      var slagLayer = attachMesh(new THREE.CylinderGeometry(1.18, 1.15, 0.22, 36), slagMat, furnaceGroup, false);
      slagLayer.position.y = -1.52;

      // Interior thermal burden zones (bosh 1500, mid 600-900, top 200)
      var boshZone = attachMesh(new THREE.CylinderGeometry(1.32, 1.16, 0.62, 32), boshBurdenMat, furnaceGroup, false);
      boshZone.position.y = -1.08;

      var midZone = attachMesh(new THREE.CylinderGeometry(1.04, 1.32, 1.12, 32), midBurdenMat, furnaceGroup, false);
      midZone.position.y = -0.18;

      var topZone = attachMesh(new THREE.CylinderGeometry(0.80, 1.04, 1.18, 32), topBurdenMat, furnaceGroup, false);
      topZone.position.y = 0.98;

      // Granular ore/coke nodules on top cone
      var lumpGeo = new THREE.DodecahedronGeometry(0.085, 0);
      var lumps = new THREE.InstancedMesh(lumpGeo, topBurdenMat, 42);
      var lDummy = new THREE.Object3D();
      for (var l = 0; l < 42; l++) {
        var r = 0.14 + Math.random() * 0.62;
        var a = Math.random() * Math.PI * 2;
        lDummy.position.set(Math.cos(a) * r, 1.56 + (0.7 - r) * 0.28, Math.sin(a) * r);
        lDummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        lDummy.scale.setScalar(0.65 + Math.random() * 0.6);
        lDummy.updateMatrix();
        lumps.setMatrixAt(l, lDummy.matrix);
      }
      furnaceGroup.add(lumps);

      // Horizontal flanged reinforcing bands (back/side wrap matching phiStart..phiEnd)
      [
        { r: 1.72, y: -0.32 },
        { r: 1.46, y: 0.62 },
        { r: 1.24, y: 1.55 }
      ].forEach(function(b) {
        var bandGeo = new THREE.TorusGeometry(b.r, 0.045, 10, 40, phiLength);
        bandGeo.rotateZ(Math.PI * 0.90);
        bandGeo.rotateX(Math.PI / 2);
        var band = attachMesh(bandGeo, darkSteelMat, furnaceGroup, false);
        band.position.y = b.y;
      });

      // Vertical support columns around the back/sides
      for (var cIdx = 0; cIdx < 5; cIdx++) {
        var cAng = phiStart + 0.16 + (cIdx / 4) * (phiLength - 0.32);
        var col = attachMesh(new THREE.CylinderGeometry(0.075, 0.09, 2.25, 12), darkSteelMat, furnaceGroup, true);
        col.position.set(Math.sin(cAng) * 1.76, -1.2, Math.cos(cAng) * 1.76);
      }

      // Bustle pipe (кольцевой воздухопровод) + 6 swan-neck tuyeres (фурмы)
      var bustle = attachMesh(new THREE.TorusGeometry(1.86, 0.13, 14, 48), darkSteelMat, furnaceGroup, false);
      bustle.rotation.x = Math.PI / 2;
      bustle.position.y = -0.68;

      for (var tIdx = 0; tIdx < 7; tIdx++) {
        var tAng = phiStart + 0.25 + (tIdx / 6) * (phiLength - 0.5);
        var sx = Math.sin(tAng);
        var sz = Math.cos(tAng);
        var curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 1.86, -0.75, sz * 1.86),
          new THREE.Vector3(sx * 1.86, -1.04, sz * 1.86),
          new THREE.Vector3(sx * 1.38, -1.16, sz * 1.38)
        ]);
        attachMesh(new THREE.TubeGeometry(curve, 12, 0.055, 8, false), shellMat, furnaceGroup, false);
      }

      // Tapping spouts & glowing streams (чугунная и шлаковая лётки)
      var ironSpout = attachMesh(new THREE.BoxGeometry(1.18, 0.14, 0.26), darkSteelMat, furnaceGroup, false);
      ironSpout.position.set(-1.62, -1.92, 0.32);
      ironSpout.rotation.z = 0.15;

      var ironStream = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.14), ironMat);
      ironStream.position.set(-1.63, -1.85, 0.32);
      ironStream.rotation.z = 0.15;
      furnaceGroup.add(ironStream);

      var slagSpout = attachMesh(new THREE.BoxGeometry(1.02, 0.12, 0.22), darkSteelMat, furnaceGroup, false);
      slagSpout.position.set(1.56, -1.58, 0.22);
      slagSpout.rotation.z = -0.15;

      var slagStream = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.12), slagMat);
      slagStream.position.set(1.57, -1.52, 0.22);
      slagStream.rotation.z = -0.15;
      furnaceGroup.add(slagStream);

      // Top charging apparatus (засыпной аппарат) + gas uptake pipe
      var hopper = attachMesh(new THREE.CylinderGeometry(0.94, 0.52, 0.55, 32), shellMat, furnaceGroup, true);
      hopper.position.y = 2.54;

      var smallBell = attachMesh(new THREE.ConeGeometry(0.45, 0.26, 24), darkSteelMat, furnaceGroup, false);
      smallBell.position.y = 2.86;

      var bigBell = attachMesh(new THREE.ConeGeometry(0.64, 0.36, 32), darkSteelMat, furnaceGroup, false);
      bigBell.position.y = 2.02;

      var uptake = attachMesh(new THREE.CylinderGeometry(0.16, 0.16, 1.35, 14), shellMat, furnaceGroup, false);
      uptake.position.set(-0.98, 2.38, -0.45);
      uptake.rotation.z = 1.05;

      // Skip hoist bridge & miniature skip car (скиповый подъёмник)
      var bridgeGroup = new THREE.Group();
      furnaceGroup.add(bridgeGroup);
      [-0.22, 0.22].forEach(function(zOff) {
        var rail = attachMesh(new THREE.BoxGeometry(3.4, 0.08, 0.08), darkSteelMat, bridgeGroup, false);
        rail.position.set(1.92, 1.48, zOff - 0.15);
        rail.rotation.z = 0.88;
      });
      var skipCar = attachMesh(new THREE.BoxGeometry(0.42, 0.28, 0.38), shellMat, bridgeGroup, true);
      skipCar.position.set(1.38, 2.15, -0.15);
      skipCar.rotation.z = 0.88;

      // Instanced rising ember sparks inside the shaft
      var sparkCount = 96;
      var sparks = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.032, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffb366 }),
        sparkCount
      );
      var sparkData = [];
      var sDummy = new THREE.Object3D();
      for (var sIdx = 0; sIdx < sparkCount; sIdx++) {
        sparkData.push({
          angle: Math.random() * Math.PI * 2,
          radius: 0.15 + Math.random() * 0.72,
          y: -1.65 + Math.random() * 3.1,
          speed: 0.42 + Math.random() * 0.85,
          scale: 0.55 + Math.random() * 0.85
        });
      }
      furnaceGroup.add(sparks);

      // 3D anchor points for projected CAD callouts (spread left/right to avoid clustering)
      var anchors = {
        'pin-charger': new THREE.Vector3(-1.05, 2.52, 0.25),
        'pin-top':     new THREE.Vector3(1.18, 1.82, 0.48),
        'pin-shaft':   new THREE.Vector3(-1.28, 0.45, 0.65),
        'pin-tuyeres': new THREE.Vector3(1.85, -0.68, 0.65),
        'pin-spouts':  new THREE.Vector3(-1.95, -1.85, 0.35),
        'pin-hearth':  new THREE.Vector3(1.25, -1.78, 0.72)
      };

      // Interactive control state
      var state = {
        paused: !!opts.initialPaused,
        viewMode: 'solid',
        zoneKey: '2000',
        targetRotY: -0.26,
        currentRotY: -0.26,
        targetRotX: 0.08,
        currentRotX: 0.08,
        targetCamY: ZONE_CONFIG['2000'].camY,
        currentCamY: ZONE_CONFIG['2000'].camY,
        targetLookY: ZONE_CONFIG['2000'].lookY,
        currentLookY: ZONE_CONFIG['2000'].lookY,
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
        state.targetRotY += dx * 0.009;
        state.targetRotX = Math.max(-0.26, Math.min(0.42, state.targetRotX + dy * 0.005));
      });
      canvas.addEventListener('pointerup', function() { state.dragging = false; });
      canvas.addEventListener('pointercancel', function() { state.dragging = false; });

      function resize() {
        var w = container.clientWidth;
        var h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = w < 520 ? 11.2 : 9.6;
        camera.updateProjectionMatrix();
      }
      window.addEventListener('resize', resize);
      resize();

      var projVec = new THREE.Vector3();
      function updateProjectedCallouts() {
        var w = container.clientWidth;
        var h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        furnaceGroup.updateMatrixWorld();
        var activePinId = ZONE_CONFIG[state.zoneKey].pinId;
        var padX = Math.min(104, w * 0.24);
        var minY = 34;
        var maxY = Math.max(minY + 40, h - 72);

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

        // Sort top-to-bottom and resolve vertical label overlaps
        items.sort(function(a, b) { return a.y - b.y; });
        for (var i = 1; i < items.length; i++) {
          for (var j = 0; j < i; j++) {
            var dx = Math.abs(items[i].x - items[j].x);
            var dy = items[i].y - items[j].y;
            if (dx < 168 && dy < 34) {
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
      function tick() {
        requestAnimationFrame(tick);
        var dt = Math.min(clock.getDelta(), 0.05);

        if (!state.paused && !state.dragging) {
          state.targetRotY += dt * 0.13;
        }

        state.currentRotY += (state.targetRotY - state.currentRotY) * 0.08;
        state.currentRotX += (state.targetRotX - state.currentRotX) * 0.08;
        furnaceGroup.rotation.y = state.currentRotY;
        furnaceGroup.rotation.x = state.currentRotX;

        state.currentCamY += (state.targetCamY - state.currentCamY) * 0.06;
        state.currentLookY += (state.targetLookY - state.currentLookY) * 0.06;
        camera.position.y = state.currentCamY;
        camera.lookAt(0, state.currentLookY, 0);

        // Thermal glow interpolation
        var zCfg = ZONE_CONFIG[state.zoneKey];
        topBurdenMat.emissiveIntensity += (zCfg.topGlow - topBurdenMat.emissiveIntensity) * 0.08;
        midBurdenMat.emissiveIntensity += (zCfg.midGlow - midBurdenMat.emissiveIntensity) * 0.08;
        boshBurdenMat.emissiveIntensity += (zCfg.boshGlow - boshBurdenMat.emissiveIntensity) * 0.08;
        ironMat.emissiveIntensity += (zCfg.hearthGlow - ironMat.emissiveIntensity) * 0.08;
        hearthLight.intensity = 2.4 + (state.paused ? 0 : Math.sin(clock.elapsedTime * 3.4) * 0.35);

        // CAD vs Solid material crossfade
        var isCad = state.viewMode === 'cad';
        var solidFactor = isCad ? 0.14 : 1.0;
        var targetLineOp = isCad ? 0.92 : 0.0;

        for (var m = 0; m < solidMaterials.length; m++) {
          var mat = solidMaterials[m];
          var targetOp = mat.userData.baseOpacity * solidFactor;
          mat.opacity += (targetOp - mat.opacity) * 0.12;
        }
        cadLineMat.opacity += (targetLineOp - cadLineMat.opacity) * 0.12;

        // Rising embers
        for (var i = 0; i < sparkCount; i++) {
          var sp = sparkData[i];
          if (!state.paused) {
            sp.y += sp.speed * dt;
            sp.angle += dt * 0.55;
            if (sp.y > 1.75) sp.y = -1.65;
          }
          sDummy.position.set(
            Math.cos(sp.angle) * sp.radius,
            sp.y,
            Math.sin(sp.angle) * sp.radius
          );
          var scaleFactor = isCad ? 0.01 : Math.max(0.15, sp.scale * (1 - (sp.y + 1.65) / 4.2));
          sDummy.scale.setScalar(scaleFactor);
          sDummy.updateMatrix();
          sparks.setMatrixAt(i, sDummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;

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
        },
        setViewMode: function(mode) {
          state.viewMode = mode === 'cad' ? 'cad' : 'solid';
        },
        setPaused: function(paused) {
          state.paused = !!paused;
        },
        resetView: function() {
          state.targetRotY = -0.26;
          state.targetRotX = 0.08;
        }
      };
    }
  };

  global.BlastFurnaceHero = BlastFurnaceHero;
})(window);
