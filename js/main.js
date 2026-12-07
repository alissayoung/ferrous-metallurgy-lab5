(function() {
  'use strict';

  var ZONES = {
    '200': {
      zoneLabel: 'Колошник · 200 °C',
      formula: 'Fe₂O₃ → Fe₃O₄ → FeO  |  Газ: CO₂, N₂',
      title: 'Нагрев шихты и удаление влаги',
      note: 'Через засыпной аппарат подаются руда, флюс и кокс. Встречный поток горячих газов прогревает шихту.'
    },
    '600': {
      zoneLabel: 'Верх шахты · 600 °C',
      formula: '3Fe₂O₃ + CO → 2Fe₃O₄ + CO₂  |  CO₂ + C → 2CO',
      title: 'Начало восстановления железа',
      note: 'Оксид углерода (CO) последовательно восстанавливает оксиды железа из руды.'
    },
    '900': {
      zoneLabel: 'Шахта и распар · 900 °C',
      formula: 'FeO + CO → Fe + CO₂  |  CaO + SiO₂ → CaSiO₃',
      title: 'Шлакообразование и восстановление',
      note: 'Флюс разлагается и связывает пустую породу руды в легкоплавкий шлак CaSiO₃.'
    },
    '1500': {
      zoneLabel: 'Заплечики · 1500 °C',
      formula: '3Fe + 2CO → Fe₃C + CO₂',
      title: 'Науглероживание у фурм',
      note: 'Губчатое железо растворяет углерод (Fe₃C), плавится и стекает каплями вниз.'
    },
    '2000': {
      zoneLabel: 'Горн · 2000 °C',
      formula: 'C + O₂ → CO₂  |  Чугун: 2,14–4,5% C',
      title: 'Жидкий чугун и выпуск в ковш',
      note: 'Жидкий чугун и слой шлака сверху скапливаются в горне и вытекают через лётки.'
    }
  };

  function bootHero() {
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isPaused = reducedMotion;

    var pauseBtn = document.getElementById('pause-3d-btn');
    var resetBtn = document.getElementById('reset-view-btn');
    var stageEl = document.getElementById('viewport-stage');

    var calloutEls = {
      'pin-charger': document.getElementById('pin-charger'),
      'pin-top':     document.getElementById('pin-top'),
      'pin-shaft':   document.getElementById('pin-shaft'),
      'pin-tuyeres': document.getElementById('pin-tuyeres'),
      'pin-hearth':  document.getElementById('pin-hearth'),
      'pin-spouts':  document.getElementById('pin-spouts')
    };

    var sceneApi = null;
    if (typeof window.THREE !== 'undefined' && window.BlastFurnaceHero) {
      sceneApi = window.BlastFurnaceHero.init({
        canvas: document.getElementById('blast-furnace-canvas'),
        container: document.getElementById('canvas-layer'),
        fallbackEl: document.getElementById('webgl-fallback'),
        callouts: calloutEls,
        initialPaused: isPaused
      });
    } else {
      var fb = document.getElementById('webgl-fallback');
      if (fb) fb.style.display = 'grid';
    }

    function syncPauseBtn() {
      pauseBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
      pauseBtn.textContent = isPaused ? 'Старт' : 'Пауза';
    }
    syncPauseBtn();

    pauseBtn.addEventListener('click', function() {
      isPaused = !isPaused;
      syncPauseBtn();
      if (sceneApi) sceneApi.setPaused(isPaused);
    });

    // View mode switch (3D <-> CAD)
    var viewBtns = document.querySelectorAll('.mode-pill');
    viewBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var mode = btn.getAttribute('data-view-btn');
        stageEl.setAttribute('data-view', mode);
        viewBtns.forEach(function(b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        if (sceneApi) sceneApi.setViewMode(mode);
      });
    });

    // Thermal zones
    var zoneBtns = document.querySelectorAll('.zone-pill');
    var fZone = document.getElementById('formula-zone');
    var fEq = document.getElementById('formula-eq');
    var popTitle = document.getElementById('popover-title');
    var popDesc = document.getElementById('popover-desc');

    function selectZone(key) {
      var data = ZONES[key];
      if (!data) return;
      zoneBtns.forEach(function(b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-zone') === key ? 'true' : 'false');
      });
      fZone.textContent = data.zoneLabel;
      fEq.textContent = data.formula;
      popTitle.textContent = data.title;
      popDesc.textContent = data.note;
      if (sceneApi) sceneApi.setZone(key);
    }

    zoneBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        selectZone(btn.getAttribute('data-zone'));
      });
    });

    resetBtn.addEventListener('click', function() {
      selectZone('2000');
      if (sceneApi) sceneApi.resetView();
    });

    // Optional single-line note popover
    var infoBtn = document.getElementById('info-toggle-btn');
    var infoPopover = document.getElementById('info-popover');
    infoBtn.addEventListener('click', function() {
      var open = infoPopover.getAttribute('data-open') === 'true';
      infoPopover.setAttribute('data-open', open ? 'false' : 'true');
      infoBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
    });

    // Roadmap Modal
    var modal = document.getElementById('roadmap-modal');
    var openBtn = document.getElementById('open-roadmap-header');
    var closeBtn = document.getElementById('close-roadmap-btn');
    var lastFocused = null;

    function openModal() {
      lastFocused = document.activeElement;
      modal.setAttribute('data-open', 'true');
      closeBtn.focus();
    }

    function closeModal() {
      modal.setAttribute('data-open', 'false');
      if (lastFocused) lastFocused.focus();
    }

    openBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', function(e) {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        if (modal.getAttribute('data-open') === 'true') closeModal();
        if (infoPopover.getAttribute('data-open') === 'true') {
          infoPopover.setAttribute('data-open', 'false');
          infoBtn.setAttribute('aria-expanded', 'false');
        }
      }
    });
  }

  window.bootFerrousHero = bootHero;
})();
