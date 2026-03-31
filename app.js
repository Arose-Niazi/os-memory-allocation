/* ===== Memory Allocation Simulator ===== */
(function () {
  'use strict';

  // ── State ──
  let blockCounter = 0;
  let processCounter = 0;

  // ── DOM refs ──
  const $ = (s) => document.querySelector(s);
  const blocksBody = $('#blocks-table tbody');
  const processesBody = $('#processes-table tbody');
  const resultsArea = $('#results-area');
  const compareToggle = $('#compare-mode');
  const singleChoices = $('#algo-choices-single');
  const compareChoices = $('#algo-choices-compare');
  const validationMsg = $('#validation-msg');
  const historyList = $('#history-list');

  // ── Algorithm names ──
  const ALGO_NAMES = {
    'first-fit': 'First Fit',
    'best-fit': 'Best Fit',
    'worst-fit': 'Worst Fit',
    'next-fit': 'Next Fit',
  };

  const PROCESS_COLORS = 10; // number of color classes

  // ── Theme ──
  function initTheme() {
    const saved = localStorage.getItem('mem-alloc-theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    else if (window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.setAttribute('data-theme', 'dark');
  }
  initTheme();

  $('#btn-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('mem-alloc-theme', next);
  });

  // ── Toast ──
  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    $('#toast-container').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3000);
  }

  // ── Table helpers ──
  function addBlockRow(id, size) {
    blockCounter++;
    const bId = id ?? `B${blockCounter}`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" value="${bId}" class="block-id" placeholder="B${blockCounter}"></td>
      <td><input type="number" value="${size ?? ''}" class="block-size" min="1" placeholder="e.g. 100"></td>
      <td><button class="btn btn-danger-ghost btn-remove" title="Remove">✕</button></td>
    `;
    tr.querySelector('.btn-remove').addEventListener('click', () => { tr.remove(); });
    blocksBody.appendChild(tr);
  }

  function addProcessRow(id, size) {
    processCounter++;
    const pId = id ?? `P${processCounter}`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" value="${pId}" class="process-id" placeholder="P${processCounter}"></td>
      <td><input type="number" value="${size ?? ''}" class="process-size" min="1" placeholder="e.g. 50"></td>
      <td><button class="btn btn-danger-ghost btn-remove" title="Remove">✕</button></td>
    `;
    tr.querySelector('.btn-remove').addEventListener('click', () => { tr.remove(); });
    processesBody.appendChild(tr);
  }

  function getBlocks() {
    const rows = blocksBody.querySelectorAll('tr');
    const blocks = [];
    let valid = true;
    rows.forEach((tr) => {
      const id = tr.querySelector('.block-id').value.trim();
      const sizeEl = tr.querySelector('.block-size');
      const size = parseInt(sizeEl.value, 10);
      if (!id || isNaN(size) || size <= 0) {
        valid = false;
        sizeEl.classList.add('invalid');
      } else {
        sizeEl.classList.remove('invalid');
        blocks.push({ id, size });
      }
    });
    return valid ? blocks : null;
  }

  function getProcesses() {
    const rows = processesBody.querySelectorAll('tr');
    const procs = [];
    let valid = true;
    rows.forEach((tr) => {
      const id = tr.querySelector('.process-id').value.trim();
      const sizeEl = tr.querySelector('.process-size');
      const size = parseInt(sizeEl.value, 10);
      if (!id || isNaN(size) || size <= 0) {
        valid = false;
        sizeEl.classList.add('invalid');
      } else {
        sizeEl.classList.remove('invalid');
        procs.push({ id, size });
      }
    });
    return valid ? procs : null;
  }

  // ── Buttons ──
  $('#btn-add-block').addEventListener('click', () => addBlockRow());
  $('#btn-add-process').addEventListener('click', () => addProcessRow());

  $('#btn-example').addEventListener('click', () => {
    blocksBody.innerHTML = '';
    processesBody.innerHTML = '';
    blockCounter = 0;
    processCounter = 0;
    [['B1', 100], ['B2', 500], ['B3', 200], ['B4', 300], ['B5', 600]].forEach(([id, s]) => addBlockRow(id, s));
    [['P1', 212], ['P2', 417], ['P3', 112], ['P4', 426]].forEach(([id, s]) => addProcessRow(id, s));
    toast('Example loaded', 'success');
  });

  $('#btn-reset').addEventListener('click', () => {
    blocksBody.innerHTML = '';
    processesBody.innerHTML = '';
    blockCounter = 0;
    processCounter = 0;
    resultsArea.innerHTML = '';
    validationMsg.classList.add('hidden');
    addBlockRow(); addBlockRow(); addBlockRow();
    addProcessRow(); addProcessRow();
  });

  // Compare toggle
  compareToggle.addEventListener('change', () => {
    const on = compareToggle.checked;
    singleChoices.classList.toggle('hidden', on);
    compareChoices.classList.toggle('hidden', !on);
  });

  // ── Allocation Algorithms ──
  function allocate(algo, blocks, processes) {
    // Deep copy blocks
    const mem = blocks.map((b) => ({ ...b, remaining: b.size, process: null, internal: 0 }));
    const steps = [];
    let lastIndex = 0; // for next-fit

    processes.forEach((proc, pi) => {
      let chosen = -1;
      let reason = '';

      if (algo === 'first-fit') {
        for (let i = 0; i < mem.length; i++) {
          if (mem[i].remaining >= proc.size && !mem[i].process) {
            chosen = i;
            reason = `First block large enough (${mem[i].id}: ${mem[i].size} KB ≥ ${proc.size} KB)`;
            break;
          }
        }
      } else if (algo === 'best-fit') {
        let bestDiff = Infinity;
        for (let i = 0; i < mem.length; i++) {
          if (mem[i].remaining >= proc.size && !mem[i].process) {
            const diff = mem[i].remaining - proc.size;
            if (diff < bestDiff) {
              bestDiff = diff;
              chosen = i;
            }
          }
        }
        if (chosen >= 0) {
          reason = `Smallest fitting block (${mem[chosen].id}: ${mem[chosen].size} KB, waste = ${mem[chosen].remaining - proc.size} KB)`;
        }
      } else if (algo === 'worst-fit') {
        let worstDiff = -1;
        for (let i = 0; i < mem.length; i++) {
          if (mem[i].remaining >= proc.size && !mem[i].process) {
            const diff = mem[i].remaining - proc.size;
            if (diff > worstDiff) {
              worstDiff = diff;
              chosen = i;
            }
          }
        }
        if (chosen >= 0) {
          reason = `Largest available block (${mem[chosen].id}: ${mem[chosen].size} KB, leftover = ${mem[chosen].remaining - proc.size} KB)`;
        }
      } else if (algo === 'next-fit') {
        for (let j = 0; j < mem.length; j++) {
          const i = (lastIndex + j) % mem.length;
          if (mem[i].remaining >= proc.size && !mem[i].process) {
            chosen = i;
            reason = `First fit from last position (starting at ${mem[lastIndex].id}, found ${mem[i].id}: ${mem[i].size} KB)`;
            lastIndex = (i + 1) % mem.length;
            break;
          }
        }
      }

      if (chosen >= 0) {
        mem[chosen].process = proc.id;
        mem[chosen].internal = mem[chosen].remaining - proc.size;
        mem[chosen].remaining = 0;
        mem[chosen].processIndex = pi;
        steps.push({ proc: proc.id, block: mem[chosen].id, allocated: true, reason });
      } else {
        steps.push({ proc: proc.id, block: null, allocated: false, reason: `No block large enough for ${proc.size} KB` });
      }
    });

    // Fragmentation analysis
    const totalInternal = mem.reduce((s, b) => s + (b.process ? b.internal : 0), 0);
    const freeBlocks = mem.filter((b) => !b.process);
    const totalExternal = freeBlocks.reduce((s, b) => s + b.remaining, 0);
    const externalCount = freeBlocks.length;
    const totalMemory = mem.reduce((s, b) => s + b.size, 0);
    const allocated = steps.filter((s) => s.allocated).length;
    const failed = steps.filter((s) => !s.allocated).length;

    return {
      mem,
      steps,
      fragmentation: {
        internal: totalInternal,
        external: totalExternal,
        externalCount,
        totalMemory,
        allocated,
        failed,
        utilization: totalMemory > 0 ? (((totalMemory - totalInternal - totalExternal) / totalMemory) * 100).toFixed(1) : '0',
      },
    };
  }

  // ── Render Results ──
  function renderResult(algo, result) {
    const card = document.createElement('div');
    card.className = 'card result-card';
    card.innerHTML = `<span class="algo-badge">${ALGO_NAMES[algo]}</span>`;

    // Memory map
    const mapDiv = document.createElement('div');
    mapDiv.className = 'memory-map';
    mapDiv.innerHTML = '<h4>Memory Map</h4>';
    const bar = document.createElement('div');
    bar.className = 'memory-bar';
    const totalSize = result.mem.reduce((s, b) => s + b.size, 0);

    result.mem.forEach((block) => {
      const seg = document.createElement('div');
      const pct = ((block.size / totalSize) * 100).toFixed(2);
      seg.style.flex = `0 0 ${pct}%`;

      if (block.process) {
        const ci = block.processIndex % PROCESS_COLORS;
        seg.className = `memory-segment allocated proc-color-${ci}`;
        seg.innerHTML = `
          <span class="seg-label">${block.process}</span>
          <span class="seg-size">${block.size} KB</span>
          <span class="seg-block-id">${block.id}</span>
        `;
      } else {
        seg.className = 'memory-segment free';
        seg.innerHTML = `
          <span class="seg-label">Free</span>
          <span class="seg-size">${block.size} KB</span>
          <span class="seg-block-id">${block.id}</span>
        `;
      }
      bar.appendChild(seg);
    });
    mapDiv.appendChild(bar);
    card.appendChild(mapDiv);

    // Steps
    const stepsDiv = document.createElement('div');
    stepsDiv.className = 'steps-section';
    stepsDiv.innerHTML = '<h4>Allocation Steps</h4>';
    const list = document.createElement('ol');
    list.className = 'step-list';
    result.steps.forEach((step, i) => {
      const li = document.createElement('li');
      li.className = `step-item ${step.allocated ? 'allocated' : 'failed'}`;
      if (step.allocated) {
        li.innerHTML = `
          <span class="step-num">${i + 1}</span>
          <span class="step-text"><b>${step.proc}</b> → ${step.block} <span class="step-reason">— ${step.reason}</span></span>
        `;
      } else {
        li.innerHTML = `
          <span class="step-num">${i + 1}</span>
          <span class="step-text"><b>${step.proc}</b> — <span style="color:var(--danger)">Not allocated</span> <span class="step-reason">— ${step.reason}</span></span>
        `;
      }
      list.appendChild(li);
    });
    stepsDiv.appendChild(list);
    card.appendChild(stepsDiv);

    // Fragmentation
    const fragDiv = document.createElement('div');
    fragDiv.className = 'frag-section';
    fragDiv.innerHTML = '<h4>Fragmentation Analysis</h4>';
    const fg = result.fragmentation;
    fragDiv.innerHTML += `
      <div class="frag-grid">
        <div class="frag-stat">
          <div class="frag-value">${fg.internal} KB</div>
          <div class="frag-label">Internal Fragmentation</div>
        </div>
        <div class="frag-stat">
          <div class="frag-value">${fg.external} KB</div>
          <div class="frag-label">External Fragmentation</div>
        </div>
        <div class="frag-stat">
          <div class="frag-value">${fg.externalCount}</div>
          <div class="frag-label">Free Blocks</div>
        </div>
        <div class="frag-stat">
          <div class="frag-value">${fg.utilization}%</div>
          <div class="frag-label">Memory Utilization</div>
        </div>
        <div class="frag-stat">
          <div class="frag-value">${fg.allocated}/${fg.allocated + fg.failed}</div>
          <div class="frag-label">Processes Allocated</div>
        </div>
      </div>
    `;
    card.appendChild(fragDiv);

    return card;
  }

  // ── Simulate ──
  $('#btn-simulate').addEventListener('click', () => {
    validationMsg.classList.add('hidden');
    const blocks = getBlocks();
    const procs = getProcesses();

    if (!blocks || !procs) {
      validationMsg.textContent = 'Please fill in all fields with valid positive numbers.';
      validationMsg.classList.remove('hidden');
      return;
    }
    if (blocks.length === 0) {
      validationMsg.textContent = 'Add at least one memory block.';
      validationMsg.classList.remove('hidden');
      return;
    }
    if (procs.length === 0) {
      validationMsg.textContent = 'Add at least one process.';
      validationMsg.classList.remove('hidden');
      return;
    }

    // Check duplicate IDs
    const blockIds = blocks.map((b) => b.id);
    const procIds = procs.map((p) => p.id);
    if (new Set(blockIds).size !== blockIds.length) {
      validationMsg.textContent = 'Block IDs must be unique.';
      validationMsg.classList.remove('hidden');
      return;
    }
    if (new Set(procIds).size !== procIds.length) {
      validationMsg.textContent = 'Process IDs must be unique.';
      validationMsg.classList.remove('hidden');
      return;
    }

    resultsArea.innerHTML = '';
    const container = document.createElement('div');
    container.className = 'results-container';

    if (compareToggle.checked) {
      const algoA = $('#algo-a').value;
      const algoB = $('#algo-b').value;
      const resA = allocate(algoA, blocks, procs);
      const resB = allocate(algoB, blocks, procs);

      const grid = document.createElement('div');
      grid.className = 'compare-grid';
      grid.appendChild(renderResult(algoA, resA));
      grid.appendChild(renderResult(algoB, resB));
      container.appendChild(grid);

      saveHistory(blocks, procs, `${ALGO_NAMES[algoA]} vs ${ALGO_NAMES[algoB]}`);
    } else {
      const algo = document.querySelector('input[name="algorithm"]:checked').value;
      const result = allocate(algo, blocks, procs);
      container.appendChild(renderResult(algo, result));
      saveHistory(blocks, procs, ALGO_NAMES[algo]);
    }

    resultsArea.appendChild(container);
    resultsArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ── History ──
  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem('mem-alloc-history') || '[]');
    } catch {
      return [];
    }
  }

  function saveHistory(blocks, procs, algoLabel) {
    const history = getHistory();
    history.unshift({
      id: Date.now(),
      algo: algoLabel,
      blocks,
      procs,
      time: new Date().toLocaleString(),
    });
    if (history.length > 20) history.length = 20;
    localStorage.setItem('mem-alloc-history', JSON.stringify(history));
    renderHistory();
  }

  function renderHistory() {
    const history = getHistory();
    if (history.length === 0) {
      historyList.innerHTML = '<p class="history-empty">No simulations yet</p>';
      return;
    }
    historyList.innerHTML = '';
    history.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'history-item';
      div.innerHTML = `
        <div class="history-algo">${item.algo}</div>
        <div class="history-meta">${item.blocks.length} blocks, ${item.procs.length} processes</div>
        <div class="history-time">${item.time}</div>
      `;
      div.addEventListener('click', () => loadHistory(item));
      historyList.appendChild(div);
    });
  }

  function loadHistory(item) {
    blocksBody.innerHTML = '';
    processesBody.innerHTML = '';
    blockCounter = 0;
    processCounter = 0;
    item.blocks.forEach((b) => addBlockRow(b.id, b.size));
    item.procs.forEach((p) => addProcessRow(p.id, p.size));
    toast('Configuration loaded from history', 'info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  $('#btn-clear-history').addEventListener('click', () => {
    localStorage.removeItem('mem-alloc-history');
    renderHistory();
    toast('History cleared', 'info');
  });

  // ── Share via URL ──
  $('#btn-share').addEventListener('click', () => {
    const blocks = getBlocks();
    const procs = getProcesses();
    if (!blocks || !procs) {
      toast('Fix inputs before sharing', 'error');
      return;
    }
    const data = {
      b: blocks.map((b) => `${b.id}:${b.size}`).join(','),
      p: procs.map((p) => `${p.id}:${p.size}`).join(','),
    };
    if (compareToggle.checked) {
      data.cmp = `${$('#algo-a').value},${$('#algo-b').value}`;
    } else {
      data.a = document.querySelector('input[name="algorithm"]:checked').value;
    }
    const params = new URLSearchParams(data);
    const url = `${location.origin}${location.pathname}?${params}`;
    navigator.clipboard.writeText(url).then(() => {
      toast('Link copied to clipboard!', 'success');
    }).catch(() => {
      prompt('Copy this link:', url);
    });
  });

  function loadFromURL() {
    const params = new URLSearchParams(location.search);
    if (!params.has('b') || !params.has('p')) return;

    try {
      blocksBody.innerHTML = '';
      processesBody.innerHTML = '';
      blockCounter = 0;
      processCounter = 0;

      params.get('b').split(',').forEach((s) => {
        const [id, size] = s.split(':');
        addBlockRow(id, parseInt(size, 10));
      });
      params.get('p').split(',').forEach((s) => {
        const [id, size] = s.split(':');
        addProcessRow(id, parseInt(size, 10));
      });

      if (params.has('cmp')) {
        compareToggle.checked = true;
        compareToggle.dispatchEvent(new Event('change'));
        const [a, b] = params.get('cmp').split(',');
        $('#algo-a').value = a;
        $('#algo-b').value = b;
      } else if (params.has('a')) {
        const radio = document.querySelector(`input[name="algorithm"][value="${params.get('a')}"]`);
        if (radio) radio.checked = true;
      }

      // Auto-simulate
      setTimeout(() => $('#btn-simulate').click(), 100);
    } catch {
      // silently fail
    }
  }

  // ── Init ──
  addBlockRow(); addBlockRow(); addBlockRow();
  addProcessRow(); addProcessRow();
  renderHistory();
  loadFromURL();
})();
