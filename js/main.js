(function() {
  'use strict';

  var THERMAL_ZONES = {
    '200': {
      title: 'Нагрев шихты и удаление влаги',
      tempLabel: 'Колошник · 200 °C',
      formula: 'Fe₂O₃ (CO) → Fe₃O₄ (CO) → FeO  |  Отходящий газ: CO₂, N₂',
      desc: 'Через верхнюю и нижнюю воронки засыпного аппарата загружаются руда, флюс и кокс. Встречный поток горячих газов прогревает шихту.'
    },
    '600': {
      title: 'Начало косвенного восстановления железа',
      tempLabel: 'Верх шахты · 600 °C',
      formula: '3Fe₂O₃ + CO → 2Fe₃O₄ + CO₂  |  CO₂ + C → 2CO  |  Fe₃O₄ + CO → 3FeO + CO₂',
      desc: 'Оксид углерода (CO), образующийся при газификации кокса, последовательно восстанавливает оксиды железа.'
    },
    '900': {
      title: 'Восстановление FeO и шлакообразование',
      tempLabel: 'Шахта и распар · 800–1000 °C',
      formula: 'FeO + CO → Fe + CO₂  |  CaCO₃ → CaO + CO₂  |  CaO + SiO₂ → CaSiO₃',
      desc: 'Флюс (известняк) разлагается и связывает пустую породу руды (SiO₂) и золу кокса в легкоплавкий шлак.'
    },
    '1500': {
      title: 'Науглероживание железа в заплечиках',
      tempLabel: 'Заплечики · 1500 °C',
      formula: '3Fe + 2CO → Fe₃C + CO₂  |  CO₂ + C → 2CO',
      desc: 'Восстановленное губчатое железо растворяет углерод (образуется цементит Fe₃C), температура плавления снижается и металл стекает вниз.'
    },
    '2000': {
      title: 'Горение кокса у фурм и выпуск чугуна',
      tempLabel: 'Горн · 2000 °C',
      formula: 'C + O₂ → CO₂  |  Чугун: сплав Fe + C (2,14–4,5%)',
      desc: 'В горне скапливается жидкий чугун и слой шлака сверху. Их периодически выпускают через чугунную и шлаковую лётки.'
    }
  };

  function bootHero() {
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var isPaused = reducedMotion;

    var pauseBtn = document.getElementById('pause-3d-btn');
    var resetBtn = document.getElementById('reset-view-btn');
    var stagePanel = document.getElementById('stage-panel');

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
        container: document.getElementById('canvas-container'),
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
      pauseBtn.textContent = isPaused ? 'Возобновить 3D' : 'Пауза 3D';
    }
    syncPauseBtn();

    pauseBtn.addEventListener('click', function() {
      isPaused = !isPaused;
      syncPauseBtn();
      if (sceneApi) sceneApi.setPaused(isPaused);
    });

    resetBtn.addEventListener('click', function() {
      if (sceneApi) sceneApi.resetView();
    });

    // View mode switch (3D-макет <-> Чертёж CAD)
    var viewBtns = document.querySelectorAll('.view-btn');
    viewBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var mode = btn.getAttribute('data-view-btn');
        stagePanel.setAttribute('data-view', mode);
        viewBtns.forEach(function(b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        if (sceneApi) sceneApi.setViewMode(mode);
      });
    });

    // 5-stage thermal zone buttons
    var zoneBtns = document.querySelectorAll('.zone-step-btn');
    var rTitle = document.getElementById('readout-title');
    var rTemp = document.getElementById('readout-temp');
    var rFormula = document.getElementById('readout-formula');
    var rDesc = document.getElementById('readout-desc');
    var gaugeTemp = document.getElementById('gauge-temp-val');

    zoneBtns.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var key = btn.getAttribute('data-zone');
        var data = THERMAL_ZONES[key];
        if (!data) return;

        zoneBtns.forEach(function(b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        rTitle.textContent = data.title;
        rTemp.textContent = data.tempLabel;
        rFormula.textContent = data.formula;
        rDesc.textContent = data.desc;
        gaugeTemp.textContent = data.tempLabel;

        if (sceneApi) sceneApi.setZone(key);
      });
    });

    // Roadmap Modal
    var modal = document.getElementById('roadmap-modal');
    var openHeaderBtn = document.getElementById('open-roadmap-header');
    var openCtaBtn = document.getElementById('open-roadmap-cta');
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

    openHeaderBtn.addEventListener('click', openModal);
    openCtaBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', function(e) {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && modal.getAttribute('data-open') === 'true') {
        closeModal();
      }
    });
  }

  window.bootFerrousHero = bootHero;
})();
