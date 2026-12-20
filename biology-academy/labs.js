/* BioAtlas LK — Interactive UI Workbenches for all 10 Biology Academy Laboratories.
 * Consumes pure deterministic models from globalThis.BioAtlasSimEngine.
 * Never persists private learner inputs to localStorage or network; strictly in-memory per tab.
 */
((root) => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  }

  function svgEl(tag, attrs = {}, text) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function badge(text, variant = '') {
    return el('span', text, variant ? `lab-badge lab-badge-${variant}` : 'lab-badge');
  }

  function assumptionsBox(items) {
    const box = el('details', undefined, 'lab-assumptions');
    box.append(el('summary', 'Model assumptions & syllabus boundary'));
    const ul = el('ul');
    for (const line of items) ul.append(el('li', line));
    box.append(ul);
    return box;
  }

  function sliderControl(labelText, { id, min, max, step = 1, value, unit = '' }, onChange) {
    const wrap = el('label', undefined, 'lab-slider');
    const head = el('span', undefined, 'lab-slider-head');
    const title = el('span', labelText);
    const out = el('output', `${value}${unit}`);
    head.append(title, out);
    const input = el('input');
    input.type = 'range';
    if (id) input.id = id;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('input', () => {
      out.textContent = `${input.value}${unit}`;
      onChange(Number(input.value), input);
    });
    wrap.append(head, input);
    return { wrap, input, out };
  }

  function selectControl(labelText, options, initialValue, onChange) {
    const wrap = el('label', undefined, 'lab-field');
    wrap.append(el('span', labelText));
    const select = el('select');
    for (const [value, label] of options) {
      const opt = el('option', label);
      opt.value = value;
      if (value === initialValue) opt.selected = true;
      select.append(opt);
    }
    select.addEventListener('change', () => onChange(select.value));
    wrap.append(select);
    return { wrap, select };
  }

  function createPlaybackButton(container, { startLabel = '▶ Play', stopLabel = '⏸ Pause', getIntervalMs = () => 900, onTick }) {
    let timer = null;
    const btn = el('button', startLabel, 'lab-chip');
    btn.type = 'button';
    btn.setAttribute('data-lab-playback', 'paused');
    function stop() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      btn.textContent = startLabel;
      btn.setAttribute('data-lab-playback', 'paused');
      btn.classList.remove('lab-chip-active');
    }
    function scheduleNext() {
      if (!container.isConnected) {
        stop();
        return;
      }
      timer = setTimeout(() => {
        if (!container.isConnected) {
          stop();
          return;
        }
        onTick();
        if (timer !== null) scheduleNext();
      }, Math.max(180, Number(getIntervalMs()) || 900));
    }
    btn.addEventListener('click', () => {
      if (timer !== null) {
        stop();
      } else {
        btn.textContent = stopLabel;
        btn.setAttribute('data-lab-playback', 'playing');
        btn.classList.add('lab-chip-active');
        scheduleNext();
      }
    });
    return { btn, stop };
  }

  function exportSvgButton(svg, filename, isSharedFn) {
    const btn = el('button', 'Download SVG diagram', 'lab-chip lab-svg-export');
    btn.type = 'button';
    btn.setAttribute('data-academy-private-handoff', '1');
    btn.setAttribute('data-svg-export', filename);
    if (isSharedFn && isSharedFn()) btn.hidden = true;
    btn.addEventListener('click', () => {
      if (isSharedFn && isSharedFn()) return;
      try {
        const clone = svg.cloneNode(true);
        clone.setAttribute('xmlns', SVG_NS);
        const style = svgEl('style', {}, `
          svg { background: #15231c; font-family: system-ui, -apple-system, sans-serif; }
          .svg-plot-bg { fill: #0e1814; stroke: #3d5a4b; stroke-width: 1; }
          .svg-grid { stroke: #3d5a4b; stroke-opacity: 0.45; stroke-dasharray: 3 3; }
          .svg-axis { stroke: #bfd4c7; stroke-width: 1.5; }
          .svg-axis-text { fill: #bfd4c7; font-size: 10px; }
          .svg-axis-label { fill: #eef9f2; font-size: 11px; font-weight: 700; }
          .svg-highlight { fill: #ffbf69; stroke: #eef9f2; stroke-width: 2; }
          .svg-gel-bg { fill: #1b2d24; stroke: #3d5a4b; stroke-width: 1.5; }
          .svg-well { fill: #0e1814; stroke: #bfd4c7; stroke-width: 1; }
          .svg-band-ladder { fill: #bfd4c7; }
          .svg-band-sample { fill: #8de0aa; }
          .svg-cell-wall { fill: none; stroke: #8de0aa; stroke-width: 4; }
          .svg-protoplast { fill: #1b3b2c; stroke: #8de0aa; stroke-width: 2; }
          .svg-pyramid-bar { fill: #1f382b; stroke: #8de0aa; stroke-width: 1.5; }
        `);
        clone.prepend(style);
        const xml = new XMLSerializer().serializeToString(clone);
        const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // Export unavailable in headless/minimal DOM environments
      }
    });
    return btn;
  }

  function drawMultiLineChart({ width = 500, height = 225, xLabel, yLabel, xMin, xMax, yMin, yMax, series, cursorX, markers = [], ariaLabel }) {
    const padL = 46; const padR = 16; const padT = 30; const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const sx = (x) => padL + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
    const sy = (y) => padT + plotH - ((y - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: 'lab-svg', role: 'img', 'aria-label': ariaLabel || `${yLabel} vs ${xLabel}` });
    svg.append(svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, class: 'svg-plot-bg', rx: 4 }));

    // Top legend strip (spaced horizontally with zero overlap)
    const legendStep = Math.floor(plotW / Math.max(1, series.length));
    series.forEach((s, idx) => {
      const lx = padL + idx * legendStep + 4;
      svg.append(svgEl('line', { x1: lx, x2: lx + 14, y1: 14, y2: 14, stroke: s.color, 'stroke-width': 3, 'stroke-dasharray': s.dash || '' }));
      svg.append(svgEl('text', { x: lx + 18, y: 18, class: 'svg-axis-text' }, s.label));
    });

    for (let i = 0; i <= 4; i += 1) {
      const yVal = yMin + ((yMax - yMin) * i) / 4;
      const yPos = sy(yVal);
      svg.append(svgEl('line', { x1: padL, x2: padL + plotW, y1: yPos, y2: yPos, class: 'svg-grid' }));
      svg.append(svgEl('text', { x: padL - 6, y: yPos + 4, 'text-anchor': 'end', class: 'svg-axis-text' }, Math.round(yVal * 10) / 10));
    }
    for (const m of markers) {
      const mx = sx(m.x);
      svg.append(svgEl('line', { x1: mx, x2: mx, y1: padT, y2: padT + plotH, stroke: m.color || '#ffbf69', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }));
      svg.append(svgEl('text', { x: mx + 3, y: padT + 12, class: 'svg-axis-text' }, m.label));
    }
    svg.append(svgEl('line', { x1: padL, x2: padL, y1: padT, y2: padT + plotH, class: 'svg-axis' }));
    svg.append(svgEl('line', { x1: padL, x2: padL + plotW, y1: padT + plotH, y2: padT + plotH, class: 'svg-axis' }));

    for (const s of series) {
      if (!s.points.length) continue;
      const d = s.points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(pt.x).toFixed(1)} ${sy(pt.y).toFixed(1)}`).join(' ');
      svg.append(svgEl('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': s.dash || '' }));
    }
    if (cursorX !== undefined && cursorX !== null) {
      const cx = sx(cursorX);
      svg.append(svgEl('line', { x1: cx, x2: cx, y1: padT, y2: padT + plotH, stroke: 'var(--ink)', 'stroke-width': 1.6, 'stroke-opacity': 0.75 }));
      for (const s of series) {
        const pt = s.points.find((p) => p.x === cursorX);
        if (pt) svg.append(svgEl('circle', { cx: cx.toFixed(1), cy: sy(pt.y).toFixed(1), r: 4.5, fill: s.color, stroke: 'var(--page)', 'stroke-width': 1.5 }));
      }
    }
    svg.append(svgEl('text', { x: padL + plotW / 2, y: height - 6, 'text-anchor': 'middle', class: 'svg-axis-label' }, xLabel));
    svg.append(svgEl('text', { x: 14, y: padT + plotH / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${padT + plotH / 2})`, class: 'svg-axis-label' }, yLabel));
    return svg;
  }

  function drawLineChart({ width = 460, height = 190, xLabel, yLabel, xMin, xMax, yMin, yMax, points, highlight, color = 'var(--accent)', ariaLabel }) {
    const padL = 48; const padR = 16; const padT = 16; const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const sx = (x) => padL + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
    const sy = (y) => padT + plotH - ((y - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: 'lab-svg', role: 'img', 'aria-label': ariaLabel || `${yLabel} vs ${xLabel}` });
    svg.append(svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, class: 'svg-plot-bg', rx: 4 }));
    for (let i = 0; i <= 4; i += 1) {
      const yVal = yMin + ((yMax - yMin) * i) / 4;
      const yPos = sy(yVal);
      svg.append(svgEl('line', { x1: padL, x2: padL + plotW, y1: yPos, y2: yPos, class: 'svg-grid' }));
      svg.append(svgEl('text', { x: padL - 6, y: yPos + 4, 'text-anchor': 'end', class: 'svg-axis-text' }, Math.round(yVal * 10) / 10));
    }
    svg.append(svgEl('line', { x1: padL, x2: padL, y1: padT, y2: padT + plotH, class: 'svg-axis' }));
    svg.append(svgEl('line', { x1: padL, x2: padL + plotW, y1: padT + plotH, y2: padT + plotH, class: 'svg-axis' }));
    if (points.length) {
      const d = points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(pt.x).toFixed(1)} ${sy(pt.y).toFixed(1)}`).join(' ');
      svg.append(svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      for (const pt of points) {
        svg.append(svgEl('circle', { cx: sx(pt.x).toFixed(1), cy: sy(pt.y).toFixed(1), r: 3.2, fill: color }));
      }
    }
    if (highlight) {
      svg.append(svgEl('circle', { cx: sx(highlight.x).toFixed(1), cy: sy(highlight.y).toFixed(1), r: 6.5, class: 'svg-highlight' }));
    }
    svg.append(svgEl('text', { x: padL + plotW / 2, y: height - 6, 'text-anchor': 'middle', class: 'svg-axis-label' }, xLabel));
    svg.append(svgEl('text', { x: 14, y: padT + plotH / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${padT + plotH / 2})`, class: 'svg-axis-label' }, yLabel));
    return svg;
  }

  /* -----------------------------------------------------------------------
   * LAB 01: MOLECULAR BIOLOGY MASTER LAB
   * ----------------------------------------------------------------------- */
  function buildMolecularLab(engine, { onHandoff, initialState }) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = {
      dna: (initialState && initialState.dna) || 'TAC CCG ATT',
      strand: (initialState && initialState.strand) || 'template3to5',
      frame: 0,
      stage: 3, // 0 DNA, 1 Replication, 2 Transcription, 3 Translation
      mutType: 'substitution',
      mutIndex: 5,
      mutBase: 'A',
      codonQuery: '',
    };

    const presets = el('div', undefined, 'lab-presets');
    for (const [label, dna, strand] of [
      ['Core fixture (3′-TAC CCG ATT-5′)', 'TAC CCG ATT', 'template3to5'],
      ['Coding fixture (5′-ATG GGC TAA-3′)', 'ATG GGC TAA', 'coding5to3'],
      ['Beta-globin snippet (Glu -> Val)', 'TAC CAC GTG GAC TGA GGA CTC CTC ATT', 'coding5to3'],
      ['EcoRI-tagged exon', 'ATG GGA ATT CGC CCG TAA', 'coding5to3'],
    ]) {
      const btn = el('button', label, 'lab-chip');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        state.dna = dna;
        state.strand = strand;
        dnaInput.value = dna;
        strandSel.select.value = strand;
        render();
      });
      presets.append(btn);
    }

    const controls = el('div', undefined, 'lab-controls-grid');
    const dnaLabel = el('label', undefined, 'lab-field lab-wide');
    dnaLabel.append(el('span', 'DNA sequence (A, T, C, G; spaces allowed)'));
    const dnaInput = el('input');
    dnaInput.type = 'text';
    dnaInput.value = state.dna;
    dnaInput.autocomplete = 'off';
    dnaInput.setAttribute('data-lab-input', 'dna-sequence');
    dnaInput.addEventListener('input', () => { state.dna = dnaInput.value; render(); });
    dnaLabel.append(dnaInput);

    const strandSel = selectControl('Input strand orientation', [
      ['template3to5', 'Template strand (3′ -> 5′)'],
      ['coding5to3', 'Coding / non-template strand (5′ -> 3′)'],
    ], state.strand, (v) => { state.strand = v; render(); });

    const frameSel = selectControl('Reading frame offset', [
      ['0', 'Frame +0 (from base 1)'],
      ['1', 'Frame +1 (shift 1 base)'],
      ['2', 'Frame +2 (shift 2 bases)'],
    ], '0', (v) => { state.frame = Number(v); render(); });
    controls.append(dnaLabel, strandSel.wrap, frameSel.wrap);

    const timeline = el('div', undefined, 'lab-timeline');
    const stageNames = ['1. DNA Architecture', '2. Semiconservative Replication', '3. Transcription (5′->3′ mRNA)', '4. Translation (Ribosome & tRNA)'];
    const backBtn = el('button', '← Back', 'lab-chip');
    backBtn.type = 'button';
    const nextBtn = el('button', 'Next stage →', 'lab-chip');
    nextBtn.type = 'button';
    const resetBtn = el('button', 'Reset fixture', 'lab-chip');
    resetBtn.type = 'button';
    const stageLabel = el('strong', '', 'lab-stage-label');
    backBtn.addEventListener('click', () => { state.stage = Math.max(0, state.stage - 1); render(); });
    nextBtn.addEventListener('click', () => { state.stage = Math.min(stageNames.length - 1, state.stage + 1); render(); });
    resetBtn.addEventListener('click', () => {
      state.dna = 'TAC CCG ATT'; state.strand = 'template3to5'; state.frame = 0; state.stage = 3;
      dnaInput.value = state.dna; strandSel.select.value = state.strand; frameSel.select.value = '0';
      render();
    });
    const playCtl = createPlaybackButton(wrap, {
      startLabel: '▶ Animate stages',
      stopLabel: '⏸ Pause stages',
      getIntervalMs: () => 1250,
      onTick: () => {
        state.stage = (state.stage + 1) % stageNames.length;
        render();
      },
    });
    timeline.append(backBtn, nextBtn, playCtl.btn, resetBtn, stageLabel);

    const output = el('div', undefined, 'lab-output');
    output.setAttribute('aria-live', 'polite');

    // Mutation bench
    const mutBox = el('section', undefined, 'lab-subpanel');
    mutBox.append(el('h4', 'Mutation Bench — Compare Reference vs Mutated'));
    const mutControls = el('div', undefined, 'lab-controls-grid');
    const mutTypeSel = selectControl('Mutation type', [
      ['substitution', 'Point substitution'],
      ['insertion', '1-base insertion (frameshift test)'],
      ['deletion', '1-base deletion (frameshift test)'],
    ], state.mutType, (v) => { state.mutType = v; render(); });
    const mutIdxWrap = el('label', undefined, 'lab-field');
    mutIdxWrap.append(el('span', 'Base position (1-indexed)'));
    const mutIdxInput = el('input');
    mutIdxInput.type = 'number'; mutIdxInput.min = '1'; mutIdxInput.max = '300'; mutIdxInput.value = String(state.mutIndex + 1);
    mutIdxInput.setAttribute('data-lab-input', 'mutation-pos');
    mutIdxInput.addEventListener('input', () => { state.mutIndex = Math.max(0, (Number(mutIdxInput.value) || 1) - 1); render(); });
    mutIdxWrap.append(mutIdxInput);
    const mutBaseSel = selectControl('New DNA base', [['A', 'A'], ['T', 'T'], ['C', 'C'], ['G', 'G']], state.mutBase, (v) => { state.mutBase = v; render(); });
    mutControls.append(mutTypeSel.wrap, mutIdxWrap, mutBaseSel.wrap);
    const mutOut = el('div', undefined, 'lab-mut-output');
    mutBox.append(mutControls, mutOut);

    // Codon explorer
    const codonBox = el('details', undefined, 'lab-assumptions');
    codonBox.append(el('summary', 'Searchable 64-Codon Genetic Code Explorer (click any codon to append)'));
    const codonSearch = el('input');
    codonSearch.type = 'search';
    codonSearch.placeholder = 'Filter by codon or amino acid (e.g. AUG, Gly, STOP)';
    codonSearch.className = 'lab-search';
    const codonGrid = el('div', undefined, 'codon-grid');
    function renderCodons() {
      const q = codonSearch.value.trim().toLowerCase();
      codonGrid.replaceChildren();
      for (const [codon, [abbr, full]] of Object.entries(engine.CODON_TABLE)) {
        if (q && !`${codon} ${abbr} ${full}`.toLowerCase().includes(q)) continue;
        const btn = el('button', `${codon} -> ${abbr}`, abbr === 'STOP' ? 'codon-btn codon-stop' : 'codon-btn');
        btn.type = 'button';
        btn.title = `${codon}: ${full}. Click to append corresponding DNA triplet.`;
        btn.addEventListener('click', () => {
          const dnaTriplet = state.strand === 'coding5to3'
            ? codon.replace(/U/g, 'T')
            : codon.split('').map((b) => ({ A: 'T', U: 'A', C: 'G', G: 'C' }[b])).join('');
          state.dna = `${state.dna.trim()} ${dnaTriplet}`.trim();
          dnaInput.value = state.dna;
          render();
        });
        codonGrid.append(btn);
      }
    }
    codonSearch.addEventListener('input', renderCodons);
    codonBox.append(codonSearch, codonGrid);
    renderCodons();

    // Cross-lab handoff
    const handoffBar = el('div', undefined, 'lab-handoff');
    const toBiotech = el('button', 'Send DNA to Lab 03 (Restriction & Gel) →', 'lab-chip');
    toBiotech.type = 'button';
    toBiotech.addEventListener('click', () => {
      const res = engine.transcribeAndTranslate(state.dna, { strand: state.strand });
      if (onHandoff) onHandoff('biotechnology', { dna: res.valid ? res.coding5to3 : 'ATG GGA ATT CGC CCG TAA' });
    });
    const toGenetics = el('button', 'Explore allele segregation in Lab 02 →', 'lab-chip');
    toGenetics.type = 'button';
    toGenetics.addEventListener('click', () => { if (onHandoff) onHandoff('inheritance', {}); });
    handoffBar.append(toBiotech, toGenetics);

    function render() {
      stageLabel.textContent = stageNames[state.stage];
      backBtn.disabled = state.stage === 0;
      nextBtn.disabled = state.stage === stageNames.length - 1;
      const res = engine.transcribeAndTranslate(state.dna, { strand: state.strand, readingFrame: state.frame });
      output.replaceChildren();
      if (!res.valid) {
        output.append(el('p', res.error, 'lab-error'));
        mutOut.replaceChildren();
        return;
      }
      const meta = el('div', undefined, 'lab-metrics');
      meta.append(
        badge(`${res.template3to5.length} bp`),
        badge(`GC ${res.gcPercent}%`),
        badge(`${res.hydrogenBonds} H-bonds`),
        badge(res.hasStartCodon ? `Start AUG at codon #${res.startIndex + 1}` : 'No AUG start codon', res.hasStartCodon ? 'ok' : 'warn'),
        badge(res.hasStopCodon ? `Stop ${res.stopCodon}` : 'No in-frame stop', res.hasStopCodon ? 'ok' : 'warn')
      );
      output.append(meta);

      const strandBox = el('div', undefined, 'seq-display');
      strandBox.append(
        el('div', `5′- ${res.coding5to3.match(/.{1,3}/g).join(' ')} -3′   (Coding / non-template DNA)`, 'seq-row'),
        el('div', `3′- ${res.template3to5.match(/.{1,3}/g).join(' ')} -5′   (Template DNA)`, 'seq-row seq-template')
      );
      if (state.stage === 1) {
        strandBox.append(
          el('p', 'Semiconservative replication: helicase unwinds H-bonds; DNA polymerase synthesizes each new complementary strand 5′->3′ (continuous leading strand, Okazaki fragments on lagging strand joined by DNA ligase). Each daughter helix retains 1 parental + 1 new strand.', 'lab-note')
        );
      }
      if (state.stage >= 2) {
        strandBox.append(el('div', `5′- ${res.mrna5to3.match(/.{1,3}/g).join(' ')} -3′   (mRNA transcript; U replaces T)`, 'seq-row seq-mrna'));
      }
      output.append(strandBox);

      if (state.stage >= 3) {
        const polyText = res.polypeptide.length
          ? `${res.polypeptide.join(' – ')}${res.hasStopCodon ? `  [STOP at ${res.stopCodon}; no amino acid added]` : '  [readthrough — no stop codon]'}`
          : (res.hasStartCodon ? 'Empty polypeptide (immediate stop).' : 'No polypeptide translated (AUG start codon absent in this reading frame).');
        const polyBanner = el('p', `Polypeptide: ${polyText}`, 'callout');
        polyBanner.setAttribute('data-lab-output', 'polypeptide');
        output.append(polyBanner);

        if (res.translationSteps.length) {
          const table = el('table', undefined, 'lab-table');
          const thead = el('thead');
          const hr = el('tr');
          for (const h of ['#', 'mRNA 5′->3′', 'tRNA anticodon 3′->5′', 'Amino acid', 'Mechanism']) hr.append(el('th', h));
          thead.append(hr);
          const tbody = el('tbody');
          for (const step of res.translationSteps) {
            const tr = el('tr');
            tr.append(
              el('td', String(step.codonIndex + 1)),
              el('td', step.codon),
              el('td', step.anticodon3to5 || '— (Release factor)'),
              el('td', `${step.aminoAcid} (${step.fullName})`),
              el('td', step.note)
            );
            tbody.append(tr);
          }
          table.append(thead, tbody);
          output.append(table);
        }
      }
      if (res.trailingBases) output.append(el('p', `Incomplete trailing bases ignored by triplet codons: "${res.trailingBases}"`, 'quiet'));

      // Mutation bench update
      mutBaseSel.select.disabled = state.mutType === 'deletion';
      const mut = engine.mutateAndCompare(state.dna, { strand: state.strand, type: state.mutType, index: state.mutIndex, base: state.mutBase });
      mutOut.replaceChildren();
      if (!mut.valid) {
        mutOut.append(el('p', mut.error, 'lab-error'));
      } else {
        const header = el('div', undefined, 'lab-metrics');
        header.append(badge(`Effect: ${mut.classification.toUpperCase()}`, mut.classification === 'silent' || mut.classification === 'no-change' ? 'ok' : 'warn'));
        if (mut.firstChangedCodon >= 0) header.append(badge(`First altered codon: #${mut.firstChangedCodon + 1}`));
        mutOut.append(
          header,
          el('p', mut.summary),
          el('div', `Reference mRNA: 5′-${mut.reference.codons.join(' ')}-3′  =>  ${mut.reference.polypeptide.join('–') || '(none)'}`, 'seq-row'),
          el('div', `Mutated   mRNA: 5′-${mut.mutated.codons.join(' ')}-3′  =>  ${mut.mutated.polypeptide.join('–') || '(none)'}`, 'seq-row seq-mrna')
        );
      }
    }

    wrap.append(presets, controls, timeline, output, mutBox, codonBox, handoffBar, assumptionsBox(engine.transcribeAndTranslate('TACCCGATT').assumptions));
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 02: GENETICS & INHERITANCE STUDIO
   * ----------------------------------------------------------------------- */
  function buildInheritanceLab(engine, { isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { mode: 'monohybrid-complete', p1: 'Aa', p2: 'Aa', sampleSize: 40, seed: 2027 };

    const modeOptions = [
      ['monohybrid-complete', 'Monohybrid (Complete Dominance)'],
      ['monohybrid-incomplete', 'Incomplete Dominance (Red / Pink / White)'],
      ['dihybrid', 'Dihybrid Independent Assortment (AaBb × AaBb)'],
      ['abo', 'ABO Multiple Alleles & Codominance'],
      ['x-linked', 'X-Linked Recessive (Haemophilia model)'],
    ];
    const parentSets = {
      'monohybrid-complete': [['AA', 'AA'], ['Aa', 'Aa'], ['aa', 'aa']],
      'monohybrid-incomplete': [['RR', 'RR (Red)'], ['Rr', 'Rr (Pink)'], ['rr', 'rr (White)']],
      dihybrid: [['AaBb', 'AaBb'], ['AABB', 'AABB'], ['aabb', 'aabb'], ['Aabb', 'Aabb'], ['aaBb', 'aaBb']],
      abo: [['IAIA', 'IAIA (A)'], ['IAi', 'IAi (A)'], ['IBIB', 'IBIB (B)'], ['IBi', 'IBi (B)'], ['IAIB', 'IAIB (AB)'], ['ii', 'ii (O)']],
      'x-linked-m': [['XHXH', 'XHXH (Unaffected female)'], ['XHXh', 'XHXh (Carrier female)'], ['XhXh', 'XhXh (Affected female)']],
      'x-linked-f': [['XHY', 'XHY (Unaffected male)'], ['XhY', 'XhY (Affected male)']],
    };

    const controls = el('div', undefined, 'lab-controls-grid');
    const modeSel = selectControl('Inheritance model', modeOptions, state.mode, (v) => {
      state.mode = v;
      syncParents();
      render();
    });
    const p1Wrap = el('label', undefined, 'lab-field');
    p1Wrap.append(el('span', 'Parent 1 (or Mother)'));
    const p1Sel = el('select');
    p1Sel.addEventListener('change', () => { state.p1 = p1Sel.value; render(); });
    p1Wrap.append(p1Sel);

    const p2Wrap = el('label', undefined, 'lab-field');
    p2Wrap.append(el('span', 'Parent 2 (or Father)'));
    const p2Sel = el('select');
    p2Sel.addEventListener('change', () => { state.p2 = p2Sel.value; render(); });
    p2Wrap.append(p2Sel);

    const nSlider = sliderControl('Simulated offspring (Monte Carlo N)', { min: 8, max: 1000, step: 4, value: state.sampleSize }, (v) => { state.sampleSize = v; render(); });
    const seedWrap = el('label', undefined, 'lab-field');
    seedWrap.append(el('span', 'Reproducible RNG seed'));
    const seedInput = el('input');
    seedInput.type = 'number'; seedInput.value = String(state.seed);
    seedInput.addEventListener('input', () => { state.seed = Number(seedInput.value) || 1; render(); });
    seedWrap.append(seedInput);

    controls.append(modeSel.wrap, p1Wrap, p2Wrap, nSlider.wrap, seedWrap);
    const out = el('div', undefined, 'lab-output');

    function populate(select, list, preferred) {
      select.replaceChildren();
      for (const [val, text] of list) {
        const o = el('option', text); o.value = val; select.append(o);
      }
      select.value = list.some(([v]) => v === preferred) ? preferred : list[0][0];
      return select.value;
    }
    function syncParents() {
      if (state.mode === 'x-linked') {
        state.p1 = populate(p1Sel, parentSets['x-linked-m'], 'XHXh');
        state.p2 = populate(p2Sel, parentSets['x-linked-f'], 'XHY');
      } else if (state.mode === 'monohybrid-incomplete') {
        state.p1 = populate(p1Sel, parentSets['monohybrid-incomplete'], 'Rr');
        state.p2 = populate(p2Sel, parentSets['monohybrid-incomplete'], 'Rr');
      } else if (state.mode === 'abo') {
        state.p1 = populate(p1Sel, parentSets.abo, 'IAi');
        state.p2 = populate(p2Sel, parentSets.abo, 'IBi');
      } else if (state.mode === 'dihybrid') {
        state.p1 = populate(p1Sel, parentSets.dihybrid, 'AaBb');
        state.p2 = populate(p2Sel, parentSets.dihybrid, 'AaBb');
      } else {
        state.p1 = populate(p1Sel, parentSets['monohybrid-complete'], 'Aa');
        state.p2 = populate(p2Sel, parentSets['monohybrid-complete'], 'Aa');
      }
    }

    function render() {
      let cross;
      if (state.mode === 'monohybrid-complete') cross = engine.monohybridCross(state.p1, state.p2, { dominance: 'complete' });
      else if (state.mode === 'monohybrid-incomplete') cross = engine.monohybridCross(state.p1, state.p2, { dominance: 'incomplete' });
      else if (state.mode === 'dihybrid') cross = engine.dihybridCross(state.p1, state.p2);
      else if (state.mode === 'abo') cross = engine.aboCross(state.p1, state.p2);
      else cross = engine.xLinkedCross(state.p1, state.p2);

      const sim = engine.simulateOffspring(cross.phenotypeCounts, state.sampleSize, state.seed);
      out.replaceChildren();

      // Punnett table
      const pTable = el('table', undefined, 'punnett-table');
      const thead = el('thead');
      const headRow = el('tr');
      headRow.append(el('th', `${cross.parents[0]} \\ ${cross.parents[1]}`));
      for (const g of cross.gametes[1]) headRow.append(el('th', g));
      thead.append(headRow);
      const tbody = el('tbody');
      cross.grid.forEach((row, rIdx) => {
        const tr = el('tr');
        tr.append(el('th', cross.gametes[0][rIdx]));
        for (const cell of row) {
          const td = el('td');
          td.append(el('strong', cell.genotype), el('span', cell.phenotype, 'punnett-pheno'));
          tr.append(td);
        }
        tbody.append(tr);
      });
      pTable.append(thead, tbody);
      out.append(pTable);

      const genoLine = Object.entries(cross.genotypeCounts).map(([g, c]) => `${g}: ${c}/${cross.totalCells}`).join(' · ');
      out.append(el('p', `Theoretical genotypes: ${genoLine}`, 'callout'));

      // Monte Carlo comparison table
      const sTable = el('table', undefined, 'lab-table');
      const sh = el('thead'); const shr = el('tr');
      for (const h of ['Phenotype', 'Expected ratio', 'Expected %', `Observed (N=${sim.sampleSize})`, 'Observed %']) shr.append(el('th', h));
      sh.append(shr);
      const sb = el('tbody');
      for (const row of sim.comparison) {
        const tr = el('tr');
        tr.append(el('td', row.label), el('td', row.expectedFraction), el('td', `${row.expectedPct}%`), el('td', String(row.observedCount)), el('td', `${row.observedPct}%`));
        sb.append(tr);
      }
      sTable.append(sh, sb);
      out.append(sTable, el('p', `Seed ${sim.seed} · χ² = ${sim.chiSquare}. ${sim.note}`, 'quiet'), assumptionsBox(cross.assumptions));
    }

    // Interactive Pedigree Deduction Explorer (Unit 06)
    const pedState = { caseId: 'autosomal-recessive', hypothesis: 'autosomal-recessive', showCarriers: false };
    const pedBox = el('section', undefined, 'lab-subpanel');
    pedBox.setAttribute('data-pedigree-explorer', '1');
    pedBox.append(el('h4', 'Interactive Pedigree Chart Deduction Explorer (Unit 06)'));
    const pedCtrls = el('div', undefined, 'lab-controls-grid');
    const pedCaseSel = selectControl('Pedigree case', [
      ['autosomal-recessive', 'Case A: Unaffected parents -> affected daughter'],
      ['autosomal-dominant', 'Case B: Vertical transmission (male-to-male)'],
      ['x-linked-recessive', 'Case C: Carrier mother -> affected sons (criss-cross)'],
    ], pedState.caseId, (v) => { pedState.caseId = v; renderPedigree(); });
    const carrierLbl = el('label', undefined, 'lab-check');
    const carrierCb = el('input');
    carrierCb.type = 'checkbox';
    carrierCb.checked = pedState.showCarriers;
    carrierCb.addEventListener('change', () => { pedState.showCarriers = carrierCb.checked; renderPedigree(); });
    carrierLbl.append(carrierCb, el('span', 'Reveal obligate carriers & genotypes'));
    pedCtrls.append(pedCaseSel.wrap, carrierLbl);
    const pedOut = el('div');

    function renderPedigree() {
      const model = engine.pedigreeAnalysisModel(pedState.caseId, pedState.hypothesis);
      pedOut.replaceChildren();
      const hypBar = el('div', undefined, 'lab-presets');
      for (const [modeId, label] of [
        ['autosomal-recessive', 'Test: Autosomal Recessive'],
        ['autosomal-dominant', 'Test: Autosomal Dominant'],
        ['x-linked-recessive', 'Test: X-Linked Recessive'],
        ['x-linked-dominant', 'Test: X-Linked Dominant'],
      ]) {
        const b = el('button', label, pedState.hypothesis === modeId ? 'lab-chip lab-chip-active' : 'lab-chip');
        b.type = 'button';
        b.setAttribute('data-ped-hyp', modeId);
        b.addEventListener('click', () => { pedState.hypothesis = modeId; renderPedigree(); });
        hypBar.append(b);
      }

      const memberMap = new Map();
      for (const g of model.generations) for (const m of g.members) memberMap.set(m.id, m);

      const svg = svgEl('svg', { viewBox: '0 0 460 248', class: 'lab-svg', role: 'img', 'aria-label': `Genetic pedigree chart for ${model.title}` });
      svg.append(svgEl('rect', { x: 6, y: 6, width: 448, height: 236, rx: 8, class: 'svg-plot-bg' }));
      for (const g of model.generations) {
        const gy = g.members[0].y;
        svg.append(svgEl('text', { x: 24, y: gy + 4, class: 'svg-axis-label' }, g.gen));
      }
      // Mating & descent connectors
      for (const [p1Id, p2Id, kids] of model.couples) {
        const p1 = memberMap.get(p1Id);
        const p2 = memberMap.get(p2Id);
        if (!p1 || !p2) continue;
        const midX = (p1.x + p2.x) / 2;
        svg.append(svgEl('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'svg-axis' }));
        if (kids.length) {
          const kidNodes = kids.map((k) => memberMap.get(k)).filter(Boolean);
          const barY = p1.y + 34;
          svg.append(svgEl('line', { x1: midX, y1: p1.y, x2: midX, y2: barY, class: 'svg-axis' }));
          const xs = kidNodes.map((k) => k.x);
          const minX = Math.min(...xs, midX);
          const maxX = Math.max(...xs, midX);
          svg.append(svgEl('line', { x1: minX, y1: barY, x2: maxX, y2: barY, class: 'svg-axis' }));
          for (const k of kidNodes) {
            svg.append(svgEl('line', { x1: k.x, y1: barY, x2: k.x, y2: k.y - 13, class: 'svg-axis' }));
          }
        }
      }
      // Individuals (Square = Male, Circle = Female, Filled = Affected, Inner dot = Carrier)
      for (const g of model.generations) {
        for (const m of g.members) {
          const fill = m.affected ? 'var(--accent)' : 'var(--panel)';
          if (m.sex === 'M') {
            svg.append(svgEl('rect', { x: m.x - 12, y: m.y - 12, width: 24, height: 24, fill, stroke: 'var(--ink)', 'stroke-width': 2 }));
          } else {
            svg.append(svgEl('circle', { cx: m.x, cy: m.y, r: 12, fill, stroke: 'var(--ink)', 'stroke-width': 2 }));
          }
          if (pedState.showCarriers && m.carrier && !m.affected) {
            svg.append(svgEl('circle', { cx: m.x, cy: m.y, r: 4.5, fill: 'var(--warn-line)' }));
          }
          const lbl = pedState.showCarriers ? `${m.id} (${m.geno})` : m.id;
          svg.append(svgEl('text', { x: m.x, y: m.y + 25, 'text-anchor': 'middle', class: 'svg-axis-text' }, lbl));
        }
      }
      // Legend footer
      svg.append(svgEl('text', { x: 230, y: 233, 'text-anchor': 'middle', class: 'svg-axis-text' }, 'Square = Male · Circle = Female · Shaded = Affected · Gold dot = Carrier (when revealed)'));

      const verdictBadge = badge(model.evaluation.verdict, model.evaluation.consistent ? 'ok' : 'warn');
      const expBtn = exportSvgButton(svg, `bioatlas-pedigree-${model.caseId}.svg`, isSharedFn);
      pedOut.append(
        hypBar,
        svg,
        el('div', undefined, 'lab-metrics'),
        el('p', model.evaluation.reason, 'callout'),
        assumptionsBox(model.assumptions)
      );
      pedOut.querySelector('.lab-metrics').append(verdictBadge, expBtn);
    }

    syncParents();
    wrap.append(controls, out, pedBox);
    pedBox.append(pedCtrls, pedOut);
    render();
    renderPedigree();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 03: BIOTECHNOLOGY — RESTRICTION DIGEST, GEL & PCR
   * ----------------------------------------------------------------------- */
  function buildBiotechLab(engine, { initialState, isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const defaultDna = 'ATGCGAATTCGCTAGCGATATCGGATCCCTAGAATTCAAGCTTCCCGGGCTA';
    const state = {
      dna: (initialState && initialState.dna) || defaultDna,
      topology: 'linear',
      enzymes: new Set(['EcoRI', 'BamHI']),
      pcrCycles: 10,
    };

    const dnaField = el('label', undefined, 'lab-field lab-wide');
    dnaField.append(el('span', 'DNA construct (5′->3′)'));
    const dnaInput = el('input');
    dnaInput.type = 'text'; dnaInput.value = state.dna; dnaInput.autocomplete = 'off';
    dnaInput.addEventListener('input', () => { state.dna = dnaInput.value; render(); });
    dnaField.append(dnaInput);

    const topoSel = selectControl('Molecule topology', [['linear', 'Linear DNA fragment'], ['circular', 'Circular plasmid vector']], state.topology, (v) => { state.topology = v; render(); });
    const enzymeBar = el('fieldset', undefined, 'lab-checks');
    enzymeBar.append(el('legend', 'Select restriction endonucleases'));
    for (const [name, info] of Object.entries(engine.RESTRICTION_ENZYMES)) {
      const lbl = el('label', undefined, 'lab-check');
      const cb = el('input');
      cb.type = 'checkbox'; cb.checked = state.enzymes.has(name);
      cb.addEventListener('change', () => {
        if (cb.checked) state.enzymes.add(name); else state.enzymes.delete(name);
        render();
      });
      lbl.append(cb, el('span', `${name} (${info.site}, ${info.endType})`));
      enzymeBar.append(lbl);
    }

    const pcrSlider = sliderControl('PCR thermal cycles', { min: 1, max: 25, step: 1, value: state.pcrCycles }, (v) => { state.pcrCycles = v; render(); });
    const out = el('div', undefined, 'lab-output');

    function render() {
      out.replaceChildren();
      const digest = engine.restrictionDigest(state.dna, [...state.enzymes], { topology: state.topology });
      if (!digest.valid) {
        out.append(el('p', digest.error, 'lab-error'));
        return;
      }
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(
        badge(`Total length: ${digest.totalLengthBp} bp`),
        badge(`Cuts: ${digest.cuts.length}`),
        badge(`Fragments: ${digest.fragments.length} (sum = ${digest.fragmentSumBp} bp)`, 'ok'),
        badge(digest.ligationCompatible ? 'Ends compatible for ligase' : 'Incompatible overhangs', digest.ligationCompatible ? 'ok' : 'warn')
      );
      out.append(metrics, el('p', digest.endCompatibilityNote, 'quiet'));

      // SVG Agarose Gel
      const svg = svgEl('svg', { viewBox: '0 0 420 225', class: 'lab-svg', role: 'img', 'aria-label': 'Conceptual agarose gel electrophoresis comparing DNA ladder and digest fragments' });
      svg.append(svgEl('rect', { x: 16, y: 10, width: 388, height: 204, rx: 8, class: 'svg-gel-bg' }));
      svg.append(svgEl('text', { x: 26, y: 24, class: 'svg-axis-text' }, '(-) Cathode'));
      svg.append(svgEl('text', { x: 26, y: 206, class: 'svg-axis-text' }, '(+) Anode (smaller fragments migrate farther)'));
      // Wells
      svg.append(svgEl('text', { x: 118, y: 38, 'text-anchor': 'middle', class: 'svg-axis-label' }, 'Ladder'));
      svg.append(svgEl('text', { x: 268, y: 38, 'text-anchor': 'middle', class: 'svg-axis-label' }, 'Digest Lane'));
      svg.append(svgEl('rect', { x: 88, y: 44, width: 60, height: 8, class: 'svg-well' }));
      svg.append(svgEl('rect', { x: 228, y: 44, width: 80, height: 8, class: 'svg-well' }));
      for (const bp of [500, 100, 50, 20, 10]) {
        const y = 58 + engine.gelMigrationDistance(bp, 1000, 5) * 130;
        svg.append(svgEl('rect', { x: 92, y: y - 2, width: 52, height: 4, rx: 1, class: 'svg-band-ladder' }));
        svg.append(svgEl('text', { x: 84, y: y + 3, 'text-anchor': 'end', class: 'svg-axis-text' }, `${bp} bp`));
      }
      for (const band of digest.gelBands) {
        const y = 58 + engine.gelMigrationDistance(band.lengthBp, 1000, 5) * 130;
        svg.append(svgEl('rect', { x: 232, y: y - 2.5, width: 72, height: 5, rx: 1.5, class: 'svg-band-sample' }));
        svg.append(svgEl('text', { x: 312, y: y + 3.5, class: 'svg-axis-text' }, `${band.lengthBp} bp`));
      }
      out.append(svg, exportSvgButton(svg, 'bioatlas-agarose-gel.svg', isSharedFn));

      const pcr = engine.pcrSimulate(state.pcrCycles, { initialCopies: 1, efficiency: 1.0 });
      const pcrBox = el('section', undefined, 'lab-subpanel');
      pcrBox.append(
        el('h4', `PCR Simulator (${pcr.cycles} cycles from 1 template)`),
        el('p', `Total strands (2^n): ${pcr.final.idealTotal.toLocaleString()} · Exact-length double-stranded target amplicons (2^n − 2n): ${pcr.final.exactTargetIdeal.toLocaleString()}`, 'callout')
      );
      const pList = el('ul');
      for (const ph of pcr.phases) pList.append(el('li', `${ph.step} (${ph.tempC} °C): ${ph.role}`));
      pcrBox.append(pList);
      out.append(pcrBox, assumptionsBox([...digest.assumptions, ...pcr.assumptions]));
    }

    wrap.append(dnaField, topoSel.wrap, enzymeBar, pcrSlider.wrap, out);
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 04: CELL BIOLOGY — OSMOSIS, ENZYMES, DIVISION & MAGNIFICATION
   * ----------------------------------------------------------------------- */
  function buildCellLab(engine, { onHandoff, isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = {
      tab: 'osmosis',
      cellType: 'plant', cellPsi: -600, extPsi: -200,
      enzyme: 'amylase', tempC: 37, pH: 6.8, substrate: 6, inhibitor: 'none',
      divMode: 'mitosis', diploid2n: 4,
      imgVal: 45, imgUnit: 'mm', actVal: 90, actUnit: 'um',
      giMeal: 'mixed', giStage: 2,
    };

    const tabs = el('div', undefined, 'lab-presets');
    const body = el('div', undefined, 'lab-output');

    function renderTabs() {
      tabs.replaceChildren();
      for (const [id, label] of [
        ['osmosis', 'Osmosis & Water Potential'],
        ['enzymes', 'Enzyme Kinetics & Denaturation'],
        ['division', 'Mitosis / Meiosis & Magnification'],
        ['digestion', 'Human GI Digestion & pH (Unit 05)'],
      ]) {
        const b = el('button', label, state.tab === id ? 'lab-chip lab-chip-active' : 'lab-chip');
        b.type = 'button';
        b.setAttribute('data-cell-tab', id);
        b.addEventListener('click', () => { state.tab = id; renderTabs(); renderBody(); });
        tabs.append(b);
      }
    }

    function renderBody() {
      body.replaceChildren();
      if (state.tab === 'osmosis') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const typeSel = selectControl('Cell type', [['plant', 'Plant cell (with cellulose cell wall)'], ['animal', 'Animal red blood cell (no cell wall)']], state.cellType, (v) => { state.cellType = v; drawOsmosis(); });
        const extSl = sliderControl('External solution Ψs', { min: -1200, max: 0, step: 50, value: state.extPsi, unit: ' kPa' }, (v) => { state.extPsi = v; drawOsmosis(); });
        const cellSl = sliderControl('Intracellular solute Ψs', { min: -1200, max: -100, step: 50, value: state.cellPsi, unit: ' kPa' }, (v) => { state.cellPsi = v; drawOsmosis(); });
        ctrls.append(typeSel.wrap, extSl.wrap, cellSl.wrap);
        const view = el('div');
        function drawOsmosis() {
          const res = engine.osmosisModel({ cellType: state.cellType, cellSoluteKPa: state.cellPsi, externalSoluteKPa: state.extPsi });
          view.replaceChildren();
          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(badge(res.stateLabel, res.netDirection === 'out-of-cell' ? 'warn' : 'ok'), badge(`Net water: ${res.netDirection}`), badge(`Final Ψp = +${res.finalPressureKPa} kPa`));
          const svg = svgEl('svg', { viewBox: '0 0 360 140', class: 'lab-svg', role: 'img', 'aria-label': `Osmosis state: ${res.stateLabel}` });
          if (state.cellType === 'plant') {
            svg.append(svgEl('rect', { x: 90, y: 20, width: 180, height: 100, rx: 14, class: 'svg-cell-wall' }));
            const inset = res.netDirection === 'out-of-cell' ? 24 : (res.netDirection === 'into-cell' ? 6 : 12);
            svg.append(svgEl('rect', { x: 90 + inset, y: 20 + inset, width: 180 - inset * 2, height: 100 - inset * 2, rx: 10, class: 'svg-protoplast' }));
          } else {
            const rx = res.netDirection === 'into-cell' ? 66 : (res.netDirection === 'out-of-cell' ? 36 : 52);
            const ry = res.netDirection === 'into-cell' ? 50 : (res.netDirection === 'out-of-cell' ? 26 : 38);
            svg.append(svgEl('ellipse', { cx: 180, cy: 70, rx, ry, class: res.netDirection === 'into-cell' ? 'svg-cell-lyse' : 'svg-protoplast' }));
          }
          const arrowText = res.netDirection === 'into-cell' ? 'H2O -> INTO cell ->' : (res.netDirection === 'out-of-cell' ? '<- H2O OUT of cell ->' : 'H2O dynamic equilibrium');
          svg.append(svgEl('text', { x: 180, y: 74, 'text-anchor': 'middle', class: 'svg-axis-label' }, arrowText));
          const toPlant = el('button', 'Continue water pathway in Lab 06 (Transpiration) →', 'lab-chip');
          toPlant.type = 'button';
          toPlant.addEventListener('click', () => { if (onHandoff) onHandoff('plant-physiology', {}); });
          view.append(metrics, svg, el('p', res.explanation, 'callout'), el('p', res.equation, 'quiet'), toPlant, assumptionsBox(res.assumptions));
        }
        body.append(ctrls, view);
        drawOsmosis();
      } else if (state.tab === 'enzymes') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const enzSel = selectControl('Enzyme', [['pepsin', 'Pepsin (opt pH 2.0)'], ['amylase', 'Salivary amylase (opt pH 6.8)'], ['trypsin', 'Trypsin (opt pH 8.2)']], state.enzyme, (v) => { state.enzyme = v; drawEnz(); });
        const inhSel = selectControl('Inhibitor', [['none', 'None'], ['competitive', 'Competitive inhibitor (raises Km)'], ['non-competitive', 'Non-competitive inhibitor (lowers Vmax)']], state.inhibitor, (v) => { state.inhibitor = v; drawEnz(); });
        const tSl = sliderControl('Temperature', { min: 5, max: 70, step: 1, value: state.tempC, unit: ' °C' }, (v) => { state.tempC = v; drawEnz(); });
        const phSl = sliderControl('pH', { min: 1, max: 13, step: 0.2, value: state.pH }, (v) => { state.pH = v; drawEnz(); });
        const sSl = sliderControl('Substrate [S]', { min: 0, max: 20, step: 1, value: state.substrate, unit: ' mM' }, (v) => { state.substrate = v; drawEnz(); });
        ctrls.append(enzSel.wrap, inhSel.wrap, tSl.wrap, phSl.wrap, sSl.wrap);
        const view = el('div');
        function drawEnz() {
          const res = engine.enzymeKinetics({ enzyme: state.enzyme, tempC: state.tempC, pH: state.pH, substrateConc: state.substrate, inhibitor: state.inhibitor });
          view.replaceChildren();
          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(badge(`Relative rate: ${res.rate}`), badge(`Saturation: ${res.saturationPct}%`), badge(res.tempState, res.tempFactor < 0.2 ? 'warn' : 'ok'));
          const chart = drawLineChart({
            xLabel: 'Substrate concentration [S] (mM)',
            yLabel: 'Reaction rate',
            xMin: 0, xMax: 20, yMin: 0, yMax: 100,
            points: res.curve.map((pt) => ({ x: pt.substrate, y: pt.rate })),
            highlight: { x: res.substrateConc, y: res.rate },
            ariaLabel: `${res.enzyme} rate versus substrate concentration`,
          });
          view.append(metrics, chart, assumptionsBox(res.assumptions));
        }
        body.append(ctrls, view);
        drawEnz();
      } else if (state.tab === 'division') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const modeSel = selectControl('Division pathway', [['mitosis', 'Mitosis (2n -> 2n)'], ['meiosis', 'Meiosis I & II (2n -> n)']], state.divMode, (v) => { state.divMode = v; drawDiv(); });
        const nSel = selectControl('Diploid chromosome number (2n)', [['4', '2n = 4 (teaching model)'], ['8', '2n = 8 (Drosophila)'], ['46', '2n = 46 (Human)']], String(state.diploid2n), (v) => { state.diploid2n = Number(v); drawDiv(); });
        ctrls.append(modeSel.wrap, nSel.wrap);
        const view = el('div');
        function drawDiv() {
          const rows = engine.cellDivisionStages(state.diploid2n, state.divMode);
          view.replaceChildren();
          const tbl = el('table', undefined, 'lab-table');
          const th = el('thead'); const thr = el('tr');
          for (const h of ['Stage', 'Chromosomes / cell', 'Chromatids / cell', 'Ploidy', 'DNA', 'Key mechanism']) thr.append(el('th', h));
          th.append(thr);
          const tb = el('tbody');
          for (const r of rows) {
            const tr = el('tr');
            tr.append(el('td', r.stage), el('td', String(r.chromosomesPerCell)), el('td', String(r.chromatidsPerCell)), el('td', r.ploidy), el('td', r.dnaRelative), el('td', r.detail));
            tb.append(tr);
          }
          tbl.append(th, tb);
          view.append(tbl);
        }
        const magBox = el('section', undefined, 'lab-subpanel');
        magBox.append(el('h4', 'Unit 01/02 Magnification Calculator (M = I / A)'));
        const mGrid = el('div', undefined, 'lab-controls-grid');
        const iInp = el('input'); iInp.type = 'number'; iInp.value = String(state.imgVal); iInp.min = '0.001'; iInp.step = 'any';
        const iWrap = el('label', undefined, 'lab-field'); iWrap.append(el('span', 'Image size (I)'), iInp);
        const iUnit = selectControl('Image unit', [['mm', 'mm'], ['cm', 'cm'], ['um', 'µm']], state.imgUnit, (v) => { state.imgUnit = v; drawMag(); });
        const aInp = el('input'); aInp.type = 'number'; aInp.value = String(state.actVal); aInp.min = '0.001'; aInp.step = 'any';
        const aWrap = el('label', undefined, 'lab-field'); aWrap.append(el('span', 'Actual size (A)'), aInp);
        const aUnit = selectControl('Actual unit', [['um', 'µm'], ['nm', 'nm'], ['mm', 'mm']], state.actUnit, (v) => { state.actUnit = v; drawMag(); });
        const magOut = el('p', '', 'callout');
        function drawMag() {
          try {
            const r = engine.magnificationCalc({ imageValue: iInp.value, imageUnit: state.imgUnit, actualValue: aInp.value, actualUnit: state.actUnit });
            magOut.textContent = r.formula;
          } catch (e) { magOut.textContent = e.message; }
        }
        iInp.addEventListener('input', drawMag); aInp.addEventListener('input', drawMag);
        mGrid.append(iWrap, iUnit.wrap, aWrap, aUnit.wrap);
        magBox.append(mGrid, magOut);
        body.append(ctrls, view, magBox);
        drawDiv();
        drawMag();
      } else if (state.tab === 'digestion') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const mealSel = selectControl('Test meal composition', [
          ['mixed', 'Mixed meal (Starch + Protein + Lipid)'],
          ['starch', 'Starch-rich meal (Rice / Bread)'],
          ['protein', 'Protein-rich meal (Egg / Lentils)'],
          ['lipid', 'Lipid-rich meal (Coconut oil / Butter)'],
        ], state.giMeal, (v) => { state.giMeal = v; drawGi(); });
        ctrls.append(mealSel.wrap);
        const stageBtns = el('div', undefined, 'lab-presets');
        const view = el('div');

        function drawGi() {
          const gi = engine.digestionTransitModel({ meal: state.giMeal, stageIndex: state.giStage });
          stageBtns.replaceChildren();
          gi.allStages.forEach((st, idx) => {
            const b = el('button', `${idx + 1}. ${st.name.split(' ')[0]} (pH ${st.pH})`, idx === state.giStage ? 'lab-chip lab-chip-active' : 'lab-chip');
            b.type = 'button';
            b.setAttribute('data-gi-stage', String(idx));
            b.addEventListener('click', () => { state.giStage = idx; drawGi(); });
            stageBtns.append(b);
          });

          view.replaceChildren();
          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(
            badge(`${gi.stage.name}`, 'ok'),
            badge(`Luminal pH ≈ ${gi.stage.pH}`, gi.stage.pH < 3 ? 'warn' : 'ok'),
            badge(`Starch ${gi.cumulativeDigestionPct.starch}% · Protein ${gi.cumulativeDigestionPct.protein}% · Lipid ${gi.cumulativeDigestionPct.lipid}%`)
          );

          const phSvg = drawLineChart({
            xLabel: 'GI Compartment (1=Mouth, 2=Stomach, 3=Duodenum, 4=Ileum)',
            yLabel: 'Luminal pH',
            xMin: 1, xMax: 4, yMin: 0, yMax: 10,
            points: gi.allStages.map((s, idx) => ({ x: idx + 1, y: s.pH })),
            highlight: { x: state.giStage + 1, y: gi.stage.pH },
            ariaLabel: 'Human GI tract luminal pH profile across Mouth, Stomach, Duodenum, and Ileum',
          });
          metrics.append(exportSvgButton(phSvg, 'bioatlas-gi-ph-profile.svg', isSharedFn));

          const tbl = el('table', undefined, 'lab-table');
          const th = el('thead'); const thr = el('tr');
          for (const h of ['Substrate', 'Agent / Enzyme', 'Product', 'Mechanism']) thr.append(el('th', h));
          th.append(thr);
          const tb = el('tbody');
          if (!gi.activeReactions.length) {
            const tr = el('tr');
            const td = el('td', `No chemical digestion of ${gi.meal} occurs in the ${gi.stage.name}.`);
            td.colSpan = 4;
            tr.append(td);
            tb.append(tr);
          } else {
            for (const rx of gi.activeReactions) {
              const tr = el('tr');
              tr.append(
                el('td', rx.substrate),
                el('td', rx.enzyme),
                el('td', rx.product),
                el('td', rx.physicalOnly ? 'PHYSICAL ONLY (NO ENZYME)' : 'Enzymatic hydrolysis')
              );
              tb.append(tr);
            }
          }
          tbl.append(th, tb);
          view.append(
            metrics,
            phSvg,
            el('p', `Secretions: ${gi.stage.secretions}`, 'callout'),
            el('p', `Mechanical / pH action: ${gi.stage.mechanical}`, 'quiet'),
            tbl,
            el('p', `Absorption: ${gi.stage.absorptionNote}`, 'quiet'),
            assumptionsBox(gi.assumptions)
          );
        }
        body.append(ctrls, stageBtns, view);
        drawGi();
      }
    }

    renderTabs();
    renderBody();
    wrap.append(tabs, body);
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 05: PHOTOSYNTHESIS & CELLULAR RESPIRATION
   * ----------------------------------------------------------------------- */
  function buildEnergyLab(engine, { onHandoff }) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { light: 60, co2: 400, tempC: 25, pathway: 'C3', respMode: 'aerobic', moles: 1 };
    const ctrls = el('div', undefined, 'lab-controls-grid');
    const pathSel = selectControl('Photosynthesis pathway', [['C3', 'C3 plant (RuBisCO direct)'], ['C4', 'C4 plant (PEP carboxylase CO2 pump)']], state.pathway, (v) => { state.pathway = v; render(); });
    const lSl = sliderControl('Light intensity', { min: 0, max: 100, step: 5, value: state.light, unit: '%' }, (v) => { state.light = v; render(); });
    const cSl = sliderControl('Ambient CO2', { min: 50, max: 1000, step: 50, value: state.co2, unit: ' ppm' }, (v) => { state.co2 = v; render(); });
    const tSl = sliderControl('Temperature', { min: 5, max: 48, step: 1, value: state.tempC, unit: ' °C' }, (v) => { state.tempC = v; render(); });
    const rSel = selectControl('Respiration ledger mode', [['aerobic', 'Aerobic respiration'], ['anaerobic-lactate', 'Anaerobic (Lactate fermentation)'], ['anaerobic-ethanol', 'Anaerobic (Ethanol fermentation)']], state.respMode, (v) => { state.respMode = v; render(); });
    ctrls.append(pathSel.wrap, lSl.wrap, cSl.wrap, tSl.wrap, rSel.wrap);

    const out = el('div', undefined, 'lab-output');
    function render() {
      const photo = engine.photosynthesisRate({ lightIntensity: state.light, co2Ppm: state.co2, tempC: state.tempC, pathway: state.pathway });
      const resp = engine.respirationLedger({ mode: state.respMode, glucoseMoles: state.moles });
      out.replaceChildren();
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(badge(`Rate: ${photo.rate} (rel. units)`), badge(`Limiting factor: ${photo.limitingFactor}`, 'warn'), badge(`Pathway: ${photo.pathway}`, 'ok'));
      const chart = drawLineChart({
        xLabel: 'Light intensity (%)', yLabel: 'Photosynthetic rate',
        xMin: 0, xMax: 100, yMin: 0, yMax: 110,
        points: photo.curve.map((pt) => ({ x: pt.light, y: pt.rate })),
        highlight: { x: photo.lightIntensity, y: photo.rate },
        ariaLabel: 'Photosynthesis rate vs light intensity limiting-factor curve',
      });

      const rPanel = el('section', undefined, 'lab-subpanel');
      rPanel.append(el('h4', 'Cellular Respiration Energy & Compartment Ledger'), el('p', resp.netEquation, 'callout'));
      if (resp.atpYieldClassicalNote) rPanel.append(el('p', resp.atpYieldClassicalNote, 'quiet'));
      const tbl = el('table', undefined, 'lab-table');
      const th = el('thead'); const thr = el('tr');
      for (const h of ['Stage', 'Compartment', 'Inputs', 'Outputs']) thr.append(el('th', h));
      th.append(thr);
      const tb = el('tbody');
      for (const s of resp.stages) {
        const tr = el('tr');
        tr.append(el('td', s.name), el('td', s.location), el('td', s.inputs), el('td', s.outputs));
        tb.append(tr);
      }
      tbl.append(th, tb);
      rPanel.append(tbl);

      const toEco = el('button', 'Trace fixed energy into Lab 09 (Trophic Pyramids) →', 'lab-chip');
      toEco.type = 'button';
      toEco.addEventListener('click', () => { if (onHandoff) onHandoff('evolution-ecology', {}); });
      out.append(metrics, chart, rPanel, toEco, assumptionsBox([...photo.assumptions, ...resp.assumptions]));
    }
    wrap.append(ctrls, out);
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 06: PLANT PHYSIOLOGY & POTOMETER
   * ----------------------------------------------------------------------- */
  function buildPlantLab(engine) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { light: 70, wind: 35, humidity: 55, tempC: 28, soilWater: 80 };
    const ctrls = el('div', undefined, 'lab-controls-grid');
    ctrls.append(
      sliderControl('Light (stomatal trigger)', { min: 0, max: 100, step: 5, value: state.light, unit: '%' }, (v) => { state.light = v; render(); }).wrap,
      sliderControl('Wind speed', { min: 0, max: 100, step: 5, value: state.wind, unit: '%' }, (v) => { state.wind = v; render(); }).wrap,
      sliderControl('Relative humidity', { min: 15, max: 98, step: 1, value: state.humidity, unit: '%' }, (v) => { state.humidity = v; render(); }).wrap,
      sliderControl('Temperature', { min: 12, max: 42, step: 1, value: state.tempC, unit: ' °C' }, (v) => { state.tempC = v; render(); }).wrap,
      sliderControl('Soil water availability', { min: 5, max: 100, step: 5, value: state.soilWater, unit: '%' }, (v) => { state.soilWater = v; render(); }).wrap
    );
    const out = el('div', undefined, 'lab-output');
    function render() {
      const res = engine.transpirationModel(state);
      out.replaceChildren();
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(
        badge(`Potometer bubble speed: ${res.potometerMmPerMin} mm/min`, 'ok'),
        badge(`Stomatal aperture: ${res.stomatalAperturePct}%`),
        badge('SIMULATED - NOT MEASURED', 'warn')
      );
      const svg = svgEl('svg', { viewBox: '0 0 420 96', class: 'lab-svg', role: 'img', 'aria-label': `Simulated bubble potometer rate ${res.potometerMmPerMin} mm per minute` });
      svg.append(svgEl('rect', { x: 20, y: 36, width: 360, height: 22, rx: 11, class: 'svg-plot-bg' }));
      const bubbleX = 340 - Math.min(280, res.rateRelative * 2.7);
      svg.append(svgEl('circle', { cx: bubbleX.toFixed(1), cy: 47, r: 8, class: 'svg-highlight' }));
      svg.append(svgEl('text', { x: 24, y: 24, class: 'svg-axis-label' }, 'Leafy shoot (pulling water <-)'));
      svg.append(svgEl('text', { x: 380, y: 24, 'text-anchor': 'end', class: 'svg-axis-text' }, 'Reservoir / scale'));
      svg.append(svgEl('text', { x: 200, y: 82, 'text-anchor': 'middle', class: 'svg-axis-text' }, `Simulated uptake rate: ${res.potometerMmPerMin} mm/min (relative index ${res.rateRelative}/100)`));

      const comp = el('div', undefined, 'lab-two-col');
      const xCard = el('div', undefined, 'lab-subpanel');
      xCard.append(el('h4', 'Xylem (Cohesion-Tension)'), el('p', res.xylemVsPhloem.xylem));
      const pCard = el('div', undefined, 'lab-subpanel');
      pCard.append(el('h4', 'Phloem (Pressure-Flow)'), el('p', res.xylemVsPhloem.phloem));
      comp.append(xCard, pCard);

      out.append(metrics, svg, el('p', `Guard cells: ${res.guardCellState}`, 'callout'), comp, assumptionsBox(res.assumptions));
    }
    wrap.append(ctrls, out);
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 07: CIRCULATION & GAS EXCHANGE
   * ----------------------------------------------------------------------- */
  function buildCardioLab(engine, { onHandoff, isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { phase: 'ventricular-systole', hr: 75, sv: 70, pCO2: 5.3, rbcStep: 3 };
    const phaseOrder = ['atrial-systole', 'ventricular-systole', 'joint-diastole'];
    const phaseBar = el('div', undefined, 'lab-presets');
    const playCtl = createPlaybackButton(wrap, {
      startLabel: '▶ Play Heartbeat',
      stopLabel: '⏸ Pause Beat',
      getIntervalMs: () => Math.max(320, Math.round((60000 / state.hr) * 0.65)),
      onTick: () => {
        const idx = phaseOrder.indexOf(state.phase);
        state.phase = phaseOrder[(idx + 1) % phaseOrder.length];
        renderPhases();
        render();
      },
    });
    const ctrls = el('div', undefined, 'lab-controls-grid');
    ctrls.append(
      sliderControl('Heart rate (HR)', { min: 45, max: 180, step: 5, value: state.hr, unit: ' bpm' }, (v) => { state.hr = v; render(); }).wrap,
      sliderControl('Stroke volume (SV)', { min: 45, max: 130, step: 5, value: state.sv, unit: ' mL' }, (v) => { state.sv = v; render(); }).wrap,
      sliderControl('Blood pCO2 (Bohr shift)', { min: 3.5, max: 9.0, step: 0.2, value: state.pCO2, unit: ' kPa' }, (v) => { state.pCO2 = v; render(); }).wrap
    );
    const out = el('div', undefined, 'lab-output');

    function renderPhases() {
      phaseBar.replaceChildren();
      for (const [id, label] of [
        ['atrial-systole', '1. Atrial Systole'],
        ['ventricular-systole', '2. Ventricular Systole'],
        ['joint-diastole', '3. Complete Diastole'],
      ]) {
        const b = el('button', label, state.phase === id ? 'lab-chip lab-chip-active' : 'lab-chip');
        b.type = 'button';
        b.addEventListener('click', () => { state.phase = id; renderPhases(); render(); });
        phaseBar.append(b);
      }
      phaseBar.append(playCtl.btn);
    }

    function render() {
      const cyc = engine.cardiacCycle({ phase: state.phase, heartRateBpm: state.hr, strokeVolumeMl: state.sv });
      const bohr = engine.oxygenDissociationCurve({ pCO2KPa: state.pCO2 });
      out.replaceChildren();
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(
        badge(`CO = ${cyc.cardiacOutputLMin} L/min`, 'ok'),
        badge(`Cycle: ${cyc.cycleSec} s (phase ${cyc.phaseSec} s)`),
        badge(`AV valves: ${cyc.avValves}`, cyc.avValves === 'OPEN' ? 'ok' : 'warn'),
        badge(`Semilunar valves: ${cyc.semilunarValves}`, cyc.semilunarValves === 'OPEN' ? 'ok' : 'warn'),
        badge(`LV ${cyc.lvPressureMmHg} mmHg · Aorta ${cyc.aorticPressureMmHg} mmHg`)
      );
      out.append(metrics, el('p', `${cyc.label}: ${cyc.flowDirection}. Heart sound: ${cyc.heartSound}.`, 'callout'));

      // Bohr curve
      const chart = drawLineChart({
        xLabel: 'Partial pressure of O2 (kPa)', yLabel: 'Hb O2 saturation (%)',
        xMin: 0, xMax: 14, yMin: 0, yMax: 100,
        points: bohr.points.map((pt) => ({ x: pt.pO2KPa, y: pt.saturationPct })),
        highlight: { x: 4, y: bohr.satAtTissuePct },
        ariaLabel: `Oxygen haemoglobin dissociation curve at pCO2 ${bohr.pCO2KPa} kPa`,
      });
      out.append(
        chart,
        exportSvgButton(chart, 'bioatlas-bohr-dissociation.svg', isSharedFn),
        el('p', `At pCO2 = ${bohr.pCO2KPa} kPa: P50 = ${bohr.p50KPa} kPa · Alveolar saturation (13 kPa) = ${bohr.satAtAlveoliPct}% · Active tissue (4 kPa) = ${bohr.satAtTissuePct}% -> O2 unloaded = ${bohr.unloadedPct}%.`, 'quiet')
      );

      // RBC tracer
      const rbcPanel = el('section', undefined, 'lab-subpanel');
      rbcPanel.append(el('h4', 'Single Red Blood Cell Circuit (Artery/Vein vs Oxygenation)'));
      const rbcList = el('ol', undefined, 'rbc-list');
      for (const stop of cyc.rbcCircuit) {
        rbcList.append(el('li', `${stop.location} — ${stop.oxygenated ? 'Oxygenated' : 'Deoxygenated'} (${stop.vesselKind})`, stop.oxygenated ? 'rbc-oxy' : 'rbc-deoxy'));
      }
      rbcPanel.append(rbcList);

      const toAtp = el('button', 'Follow delivered O2 into Lab 05 (Oxidative Phosphorylation) →', 'lab-chip');
      toAtp.type = 'button';
      toAtp.addEventListener('click', () => { if (onHandoff) onHandoff('energy-metabolism', {}); });
      out.append(rbcPanel, toAtp, assumptionsBox([...cyc.assumptions, ...bohr.assumptions]));
    }

    renderPhases();
    wrap.append(phaseBar, ctrls, out);
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 08: COORDINATION, HOMEOSTASIS, MENSTRUAL HORMONES & SARCOMERE (Unit 05)
   * ----------------------------------------------------------------------- */
  function buildHomeostasisLab(engine, { onHandoff, isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = {
      tab: 'feedback',
      system: 'thermoregulation', perturbation: 2.0, apIndex: 2,
      cycleDay: 14, fertilized: false,
      contractionPct: 45, ca2Present: true, atpPresent: true,
    };

    const tabs = el('div', undefined, 'lab-presets');
    const body = el('div', undefined, 'lab-output');

    function renderTabs() {
      tabs.replaceChildren();
      for (const [id, label] of [
        ['feedback', 'Feedback & Action Potential'],
        ['menstrual', 'Menstrual Cycle (4 Hormones)'],
        ['sarcomere', 'Sliding Filament Sarcomere'],
      ]) {
        const b = el('button', label, state.tab === id ? 'lab-chip lab-chip-active' : 'lab-chip');
        b.type = 'button';
        b.setAttribute('data-homeo-tab', id);
        b.addEventListener('click', () => { state.tab = id; renderTabs(); renderBody(); });
        tabs.append(b);
      }
    }

    function renderBody() {
      body.replaceChildren();
      if (state.tab === 'feedback') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const sysSel = selectControl('Homeostatic feedback system', [
          ['thermoregulation', 'Thermoregulation (Hypothalamus / Skin)'],
          ['blood-glucose', 'Blood Glucose (Insulin / Glucagon)'],
          ['osmoregulation', 'Osmoregulation (Nephron & ADH)'],
        ], state.system, (v) => { state.system = v; drawFeedback(); });
        const pSl = sliderControl('Perturbation from set point (− low / + high)', { min: -3, max: 3, step: 0.5, value: state.perturbation }, (v) => { state.perturbation = v; drawFeedback(); });
        ctrls.append(sysSel.wrap, pSl.wrap);
        const out = el('div');
        const apPlay = createPlaybackButton(body, {
          startLabel: '▶ Animate AP',
          stopLabel: '⏸ Pause AP',
          getIntervalMs: () => 850,
          onTick: () => {
            state.apIndex = (state.apIndex + 1) % engine.ACTION_POTENTIAL_STAGES.length;
            drawFeedback();
          },
        });

        function drawFeedback() {
          const fb = engine.negativeFeedback({ system: state.system, perturbation: state.perturbation });
          const apStages = engine.ACTION_POTENTIAL_STAGES;
          const ap = apStages[state.apIndex];
          out.replaceChildren();

          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(
            badge(`Set point: ${fb.setPoint}`),
            badge(`Perturbed: ${fb.currentValue}`, fb.perturbation === 0 ? 'ok' : 'warn'),
            badge(fb.responseSign === 0 ? 'Balanced' : (fb.responseSign < 0 ? 'Negative feedback: lowers variable' : 'Negative feedback: raises variable'), 'ok')
          );
          const chain = el('ol', undefined, 'feedback-chain');
          chain.append(
            el('li', `Stimulus: ${fb.stimulus}`),
            el('li', `Receptor / Sensor: ${fb.receptor}`),
            el('li', `Coordinating Centre: ${fb.coordinatingCenter}`),
            el('li', `Effectors: ${fb.effectors.join('; ')}`),
            el('li', `Corrective Response: ${fb.correctiveResponse}`)
          );

          const apBox = el('section', undefined, 'lab-subpanel');
          apBox.append(el('h4', 'Action Potential Stage Explorer (Illustrative Axon Membrane)'));
          const apBtns = el('div', undefined, 'lab-presets');
          apStages.forEach((s, i) => {
            const b = el('button', `${s.step}. ${s.name}`, i === state.apIndex ? 'lab-chip lab-chip-active' : 'lab-chip');
            b.type = 'button';
            b.addEventListener('click', () => { state.apIndex = i; drawFeedback(); });
            apBtns.append(b);
          });
          apBtns.append(apPlay.btn);
          const apChart = drawLineChart({
            xLabel: 'Stage', yLabel: 'Membrane potential (mV)',
            xMin: 1, xMax: 6, yMin: -90, yMax: 45,
            points: apStages.map((s) => ({ x: s.step, y: s.mv })),
            highlight: { x: ap.step, y: ap.mv },
            ariaLabel: 'Illustrative action potential membrane potential stages',
          });
          apBox.append(apBtns, apChart, exportSvgButton(apChart, 'bioatlas-action-potential.svg', isSharedFn), el('p', `${ap.name} (${ap.mv} mV): ${ap.channels} ${ap.note}`, 'callout'));

          const toCell = el('button', 'Inspect cellular osmotic consequence in Lab 04 →', 'lab-chip');
          toCell.type = 'button';
          toCell.addEventListener('click', () => { if (onHandoff) onHandoff('cell-biology', {}); });
          out.append(metrics, chain, apBox, toCell, assumptionsBox(fb.assumptions));
        }

        body.append(ctrls, out);
        drawFeedback();
      } else if (state.tab === 'menstrual') {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const daySl = sliderControl('Menstrual cycle day', { min: 1, max: 28, step: 1, value: state.cycleDay, unit: ' / 28' }, (v) => { state.cycleDay = v; drawCycle(); });
        const fertLbl = el('label', undefined, 'lab-check');
        const fertCb = el('input');
        fertCb.type = 'checkbox';
        fertCb.checked = state.fertilized;
        fertCb.addEventListener('change', () => { state.fertilized = fertCb.checked; drawCycle(); });
        fertLbl.append(fertCb, el('span', 'Fertilization & implantation (hCG corpus luteum rescue)'));
        const playCycle = createPlaybackButton(body, {
          startLabel: '▶ Play 28-Day Cycle',
          stopLabel: '⏸ Pause Cycle',
          getIntervalMs: () => 450,
          onTick: () => {
            state.cycleDay = (state.cycleDay % 28) + 1;
            daySl.input.value = String(state.cycleDay);
            daySl.out.textContent = `${state.cycleDay} / 28`;
            drawCycle();
          },
        });
        ctrls.append(daySl.wrap, fertLbl, playCycle.btn);
        const view = el('div');

        function drawCycle() {
          const cyc = engine.menstrualCycleModel({ day: state.cycleDay, fertilized: state.fertilized });
          const cur = cyc.current;
          view.replaceChildren();
          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(
            badge(`Day ${cur.day}: ${cur.phase}`, cur.day === 14 ? 'warn' : 'ok'),
            badge(cyc.feedbackMode === 'positive-feedback-switch' ? 'POSITIVE FEEDBACK (LH Surge!)' : `Control: ${cyc.feedbackMode}`, cyc.feedbackMode === 'positive-feedback-switch' ? 'warn' : 'ok'),
            badge(`Endometrium: ${cur.endometriumMm} mm`),
            badge(`FSH ${cur.fsh} · LH ${cur.lh} · E2 ${cur.oestrogen} · P4 ${cur.progesterone}`)
          );
          const svg = drawMultiLineChart({
            xLabel: 'Cycle Day (1–28)',
            yLabel: 'Relative hormone level',
            xMin: 1, xMax: 28, yMin: 0, yMax: 105,
            cursorX: cur.day,
            markers: [
              { x: 14, label: 'Ovulation (d14)', color: '#ffbf69' },
              ...(state.fertilized ? [{ x: 22, label: 'hCG rescue', color: '#8de0aa' }] : []),
            ],
            series: [
              { label: 'FSH', color: '#6cc3ff', points: cyc.series.map((p) => ({ x: p.day, y: p.fsh })) },
              { label: 'LH', color: '#ffbf69', points: cyc.series.map((p) => ({ x: p.day, y: p.lh })) },
              { label: 'Oestrogen', color: '#f28482', points: cyc.series.map((p) => ({ x: p.day, y: p.oestrogen })) },
              { label: 'Progesterone', color: '#8de0aa', points: cyc.series.map((p) => ({ x: p.day, y: p.progesterone })) },
            ],
            ariaLabel: 'Synchronized 28-day menstrual cycle FSH, LH, Oestrogen, and Progesterone hormonal curves',
          });
          // Endometrium thickness strip SVG
          const endoSvg = drawLineChart({
            width: 500, height: 130,
            xLabel: 'Cycle Day (1–28)', yLabel: 'Endometrium (mm)',
            xMin: 1, xMax: 28, yMin: 0, yMax: 14,
            points: cyc.series.map((p) => ({ x: p.day, y: p.endometriumMm })),
            highlight: { x: cur.day, y: cur.endometriumMm },
            color: '#f28482',
            ariaLabel: 'Uterine endometrium thickness across 28 days',
          });
          view.append(
            metrics,
            svg,
            exportSvgButton(svg, 'bioatlas-menstrual-hormones.svg', isSharedFn),
            endoSvg,
            el('p', cyc.feedbackExplanation, 'callout'),
            assumptionsBox(cyc.assumptions)
          );
        }
        body.append(ctrls, view);
        drawCycle();
      } else {
        const ctrls = el('div', undefined, 'lab-controls-grid');
        const cSl = sliderControl('Sarcomere contraction', { min: 0, max: 100, step: 5, value: state.contractionPct, unit: '%' }, (v) => { state.contractionPct = v; drawSarcomere(); });
        const caLbl = el('label', undefined, 'lab-check');
        const caCb = el('input');
        caCb.type = 'checkbox'; caCb.checked = state.ca2Present;
        caCb.setAttribute('data-sarcomere-ca', '1');
        caCb.addEventListener('change', () => { state.ca2Present = caCb.checked; drawSarcomere(); });
        caLbl.append(caCb, el('span', 'Ca2+ ions present (exposes actin binding sites)'));

        const atpLbl = el('label', undefined, 'lab-check');
        const atpCb = el('input');
        atpCb.type = 'checkbox'; atpCb.checked = state.atpPresent;
        atpCb.setAttribute('data-sarcomere-atp', '1');
        atpCb.addEventListener('change', () => { state.atpPresent = atpCb.checked; drawSarcomere(); });
        atpLbl.append(atpCb, el('span', 'ATP available (detaches & re-cocks myosin heads)'));
        ctrls.append(cSl.wrap, caLbl, atpLbl);
        const view = el('div');

        function drawSarcomere() {
          const s = engine.sarcomereModel({ contractionPct: state.contractionPct, ca2Present: state.ca2Present, atpPresent: state.atpPresent });
          view.replaceChildren();
          const metrics = el('div', undefined, 'lab-metrics');
          metrics.append(
            badge(`A-band = ${s.aBandUm.toFixed(2)} µm (CONSTANT)`, 'ok'),
            badge(`Sarcomere (Z-Z) = ${s.sarcomereLengthUm.toFixed(2)} µm`),
            badge(`I-band = ${s.iBandTotalUm.toFixed(2)} µm`, s.effectivePct > 0 ? 'warn' : 'ok'),
            badge(`H-zone = ${s.hZoneUm.toFixed(2)} µm`, s.hZoneUm === 0 ? 'warn' : 'ok')
          );

          // Interactive Sliding Filament Sarcomere SVG (scale: 1 um = 135 px centered at x=250)
          const cx = 250;
          const pxPerUm = 135;
          const halfSarc = (s.sarcomereLengthUm / 2) * pxPerUm;
          const zLeft = cx - halfSarc;
          const zRight = cx + halfSarc;
          const aHalf = (s.aBandUm / 2) * pxPerUm; // Constant 108 px each side!
          const actinLen = 0.95 * pxPerUm; // Constant thin filament length!

          const svg = svgEl('svg', { viewBox: '0 0 500 215', class: 'lab-svg', role: 'img', 'aria-label': `Sarcomere sliding filament diagram at ${s.effectivePct}% contraction with constant A-band ${s.aBandUm} micrometres` });
          svg.append(svgEl('rect', { x: 8, y: 8, width: 484, height: 199, rx: 8, class: 'svg-plot-bg' }));

          // M-line center reference
          svg.append(svgEl('line', { x1: cx, y1: 38, x2: cx, y2: 150, stroke: '#bfd4c7', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
          svg.append(svgEl('text', { x: cx, y: 30, 'text-anchor': 'middle', class: 'svg-axis-text' }, 'M-line'));

          // Z-lines
          svg.append(svgEl('line', { x1: zLeft, y1: 38, x2: zLeft, y2: 150, stroke: '#ffbf69', 'stroke-width': 4 }));
          svg.append(svgEl('line', { x1: zRight, y1: 38, x2: zRight, y2: 150, stroke: '#ffbf69', 'stroke-width': 4 }));
          svg.append(svgEl('text', { x: zLeft, y: 30, 'text-anchor': 'middle', class: 'svg-axis-label' }, 'Z-line'));
          svg.append(svgEl('text', { x: zRight, y: 30, 'text-anchor': 'middle', class: 'svg-axis-label' }, 'Z-line'));

          // Thin Actin filaments (fixed length, anchored to Z-lines, sliding inward)
          for (const ay of [52, 80, 108, 136]) {
            svg.append(svgEl('line', { x1: zLeft + 2, y1: ay, x2: Math.min(cx - 2, zLeft + actinLen), y2: ay, stroke: '#6cc3ff', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
            svg.append(svgEl('line', { x1: zRight - 2, y1: ay, x2: Math.max(cx + 2, zRight - actinLen), y2: ay, stroke: '#6cc3ff', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
          }

          // Thick Myosin filaments (CONSTANT length = A-band!) + cross-bridges
          for (const my of [66, 94, 122]) {
            svg.append(svgEl('rect', { x: cx - aHalf, y: my - 4, width: aHalf * 2, height: 8, rx: 3, fill: '#f28482' }));
            for (const dx of [-88, -62, -36, 36, 62, 88]) {
              const bx = cx + dx;
              svg.append(svgEl('line', { x1: bx, y1: my - 4, x2: bx + (dx < 0 ? -4 : 4), y2: my - 11, stroke: '#ffbf69', 'stroke-width': 1.8 }));
              svg.append(svgEl('line', { x1: bx, y1: my + 4, x2: bx + (dx < 0 ? -4 : 4), y2: my + 11, stroke: '#ffbf69', 'stroke-width': 1.8 }));
            }
          }

          // Brackets: A-band (constant) & H-zone (narrows)
          svg.append(svgEl('line', { x1: cx - aHalf, y1: 164, x2: cx + aHalf, y2: 164, stroke: '#f28482', 'stroke-width': 2 }));
          svg.append(svgEl('text', { x: cx, y: 178, 'text-anchor': 'middle', class: 'svg-axis-label' }, `A-band = ${s.aBandUm.toFixed(2)} µm (CONSTANT)`));
          const hHalf = (s.hZoneUm / 2) * pxPerUm;
          if (hHalf > 4) {
            svg.append(svgEl('line', { x1: cx - hHalf, y1: 188, x2: cx + hHalf, y2: 188, stroke: '#8de0aa', 'stroke-width': 2 }));
          }
          svg.append(svgEl('text', { x: cx, y: 201, 'text-anchor': 'middle', class: 'svg-axis-text' }, `H-zone = ${s.hZoneUm.toFixed(2)} µm · Half I-band = ${s.iBandHalfUm.toFixed(2)} µm · Blue = Actin · Coral = Myosin`));

          view.append(
            metrics,
            svg,
            exportSvgButton(svg, 'bioatlas-sarcomere-sliding-filament.svg', isSharedFn),
            el('p', s.stateLabel, 'callout'),
            assumptionsBox(s.assumptions)
          );
        }
        body.append(ctrls, view);
        drawSarcomere();
      }
    }

    renderTabs();
    renderBody();
    wrap.append(tabs, body);
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 09: EVOLUTION, BIODIVERSITY & SRI LANKAN ECOLOGY
   * ----------------------------------------------------------------------- */
  function buildEcologyLab(engine) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { ecoId: engine.SRI_LANKA_ECOSYSTEMS[0].id, producerE: 10000, eff: 10, initialP: 0.4, waa: 0.5, gens: 25 };

    const ecoSel = selectControl('Sri Lankan Ecosystem Atlas', engine.SRI_LANKA_ECOSYSTEMS.map((e) => [e.id, e.name]), state.ecoId, (v) => { state.ecoId = v; render(); });
    const ctrls = el('div', undefined, 'lab-controls-grid');
    ctrls.append(
      ecoSel.wrap,
      sliderControl('Trophic transfer efficiency', { min: 5, max: 20, step: 1, value: state.eff, unit: '%' }, (v) => { state.eff = v; render(); }).wrap,
      sliderControl('Selection: initial dominant allele p0', { min: 0.1, max: 0.9, step: 0.05, value: state.initialP }, (v) => { state.initialP = v; render(); }).wrap,
      sliderControl('Relative fitness of recessive aa (w_aa)', { min: 0, max: 1, step: 0.1, value: state.waa }, (v) => { state.waa = v; render(); }).wrap
    );
    const out = el('div', undefined, 'lab-output');

    function render() {
      const eco = engine.SRI_LANKA_ECOSYSTEMS.find((e) => e.id === state.ecoId) || engine.SRI_LANKA_ECOSYSTEMS[0];
      const pyr = engine.trophicEnergyFlow({ producerEnergyKJ: state.producerE, efficiencyPct: state.eff, levels: 4 });
      const sel = engine.naturalSelectionSim({ initialP: state.initialP, fitnessAA: 1, fitnessAa: 1, fitnessaa: state.waa, generations: state.gens });
      out.replaceChildren();

      const ecoCard = el('section', undefined, 'lab-subpanel');
      ecoCard.append(
        el('h4', eco.name),
        el('p', `Conditions: ${eco.conditions}`),
        el('p', `Representative NIE organisms: ${eco.organisms}`),
        el('p', `Pressures: ${eco.pressures}`),
        el('p', `Conservation: ${eco.conservation}`, 'quiet')
      );

      // SVG Energy Pyramid
      const svg = svgEl('svg', { viewBox: '0 0 420 155', class: 'lab-svg', role: 'img', 'aria-label': 'Trophic energy pyramid showing energy loss at each level' });
      pyr.trophicLevels.slice().reverse().forEach((lvl, idx) => {
        const w = 110 + idx * 78;
        const x = (420 - w) / 2;
        const y = 12 + idx * 34;
        svg.append(svgEl('rect', { x, y, width: w, height: 28, rx: 4, class: 'svg-pyramid-bar' }));
        svg.append(svgEl('text', { x: 210, y: y + 18, 'text-anchor': 'middle', class: 'svg-axis-label' }, `${lvl.name}: ${lvl.energyKJ.toLocaleString()} kJ`));
      });

      const selChart = drawLineChart({
        xLabel: 'Generation', yLabel: 'Allele frequency p',
        xMin: 0, xMax: state.gens, yMin: 0, yMax: 1,
        points: sel.history.map((h) => ({ x: h.generation, y: h.p })),
        ariaLabel: 'Dominant allele frequency p across generations under selection',
      });
      const selNote = sel.isHardyWeinberg
        ? `w_AA = w_Aa = w_aa = 1 -> Hardy-Weinberg equilibrium: p stays constant at ${sel.finalP}.`
        : `Selection against aa (w_aa = ${state.waa}): p shifts from ${sel.initialP} to ${sel.finalP} over ${state.gens} generations (recessive allele q = ${sel.finalQ} persists in heterozygotes).`;

      out.append(ecoCard, svg, selChart, el('p', selNote, 'callout'), assumptionsBox([...pyr.assumptions, ...sel.assumptions]));
    }

    wrap.append(ctrls, out);
    render();
    return wrap;
  }

  /* -----------------------------------------------------------------------
   * LAB 10: MICROBIOLOGY, ADAPTIVE IMMUNITY & APPLIED BIOLOGY
   * ----------------------------------------------------------------------- */
  function buildMicrobiologyLab(engine, { isSharedFn } = {}) {
    const wrap = el('div', undefined, 'lab-shell');
    const state = { tempC: 35, pH: 7.0, nutrients: 80, intervention: 'none', secondDay: 28, includeB: true, vaccinated: false };
    const ctrls = el('div', undefined, 'lab-controls-grid');
    const intSel = selectControl('Control / sterilization method', [
      ['none', 'None (standard batch growth)'],
      ['refrigeration', 'Refrigeration (4 °C — bacteriostatic)'],
      ['pasteurization', 'Pasteurization (72 °C — reduces vegetative cells)'],
      ['autoclave', 'Autoclaving (121 °C, 15 psi — sterilization)'],
      ['antiseptic', 'Antiseptic / disinfectant exposure'],
    ], state.intervention, (v) => { state.intervention = v; render(); });
    ctrls.append(
      intSel.wrap,
      sliderControl('Incubation temperature', { min: 4, max: 60, step: 1, value: state.tempC, unit: ' °C' }, (v) => { state.tempC = v; render(); }).wrap,
      sliderControl('Medium pH', { min: 2.5, max: 10.5, step: 0.5, value: state.pH }, (v) => { state.pH = v; render(); }).wrap,
      sliderControl('Initial nutrient supply', { min: 20, max: 100, step: 10, value: state.nutrients, unit: '%' }, (v) => { state.nutrients = v; render(); }).wrap
    );
    const out = el('div', undefined, 'lab-output');

    // Unit 05 Adaptive Immunity Kinetics subpanel
    const immBox = el('section', undefined, 'lab-subpanel');
    immBox.setAttribute('data-immunity-lab', '1');
    immBox.append(el('h4', 'Unit 05 Adaptive Immunity — Primary vs Secondary Antibody Kinetics'));
    const immCtrls = el('div', undefined, 'lab-controls-grid');
    const day2Sl = sliderControl('2nd Exposure / Booster Day', { min: 18, max: 40, step: 2, value: state.secondDay, unit: ' d' }, (v) => { state.secondDay = v; renderImmunity(); });
    const bLbl = el('label', undefined, 'lab-check');
    const bCb = el('input'); bCb.type = 'checkbox'; bCb.checked = state.includeB;
    bCb.addEventListener('change', () => { state.includeB = bCb.checked; renderImmunity(); });
    bLbl.append(bCb, el('span', 'Co-inject novel Antigen B (clonal specificity control)'));
    const vLbl = el('label', undefined, 'lab-check');
    const vCb = el('input'); vCb.type = 'checkbox'; vCb.checked = state.vaccinated;
    vCb.addEventListener('change', () => { state.vaccinated = vCb.checked; renderImmunity(); });
    vLbl.append(vCb, el('span', 'Treat Day 0 as vaccine priming (Artificial Active)'));
    immCtrls.append(day2Sl.wrap, bLbl, vLbl);
    const immOut = el('div');

    function renderImmunity() {
      const imm = engine.immuneResponseModel({ secondExposureDay: state.secondDay, includeAntigenB: state.includeB, vaccinated: state.vaccinated });
      immOut.replaceChildren();
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(
        badge(`Primary lag: ~${imm.primaryLagDays} d (peak ${imm.primaryPeakLogA} log10)`),
        badge(`Secondary lag: ~${imm.secondaryLagDays} d (peak ${imm.secondaryPeakLogA} log10 IgG)`, 'ok'),
        badge(state.includeB ? `Novel Antigen B peak: ${imm.primaryPeakLogB} log10 (Specificity verified)` : 'Single-antigen kinetics', 'ok')
      );
      const series = [
        { label: 'Anti-Antigen A (log10)', color: '#8de0aa', points: imm.series.map((p) => ({ x: p.day, y: p.antiA })) },
      ];
      if (state.includeB) {
        series.push({ label: 'Anti-Antigen B (novel)', color: '#6cc3ff', dash: '5 3', points: imm.series.map((p) => ({ x: p.day, y: p.antiB })) });
      }
      const chart = drawMultiLineChart({
        xLabel: 'Days since initial exposure',
        yLabel: 'log10(Antibody titre)',
        xMin: 0, xMax: 56, yMin: 0, yMax: 4.2,
        markers: [
          { x: 0, label: state.vaccinated ? 'Vaccine (d0)' : '1st Ag A', color: '#8de0aa' },
          { x: state.secondDay, label: state.includeB ? `2nd A + 1st B (d${state.secondDay})` : `2nd Ag A (d${state.secondDay})`, color: '#ffbf69' },
        ],
        series,
        ariaLabel: 'Logarithmic serum antibody titre comparing primary and secondary humoral immune responses',
      });
      const tbl = el('table', undefined, 'lab-table');
      const th = el('thead'); const thr = el('tr');
      for (const h of ['Immunity Type', 'Antigen Exposure', 'Memory Cells?', 'Duration', 'Sri Lankan / NIE Example']) thr.append(el('th', h));
      th.append(thr);
      const tb = el('tbody');
      for (const row of imm.matrix) {
        const tr = el('tr');
        tr.append(el('td', row.type), el('td', row.antigenExposure), el('td', row.memoryCells ? 'Yes' : 'No'), el('td', row.duration), el('td', row.example));
        tb.append(tr);
      }
      tbl.append(th, tb);
      immOut.append(
        metrics,
        chart,
        exportSvgButton(chart, 'bioatlas-adaptive-immunity-kinetics.svg', isSharedFn),
        el('p', imm.vaccineNote, 'callout'),
        tbl,
        assumptionsBox(imm.assumptions)
      );
    }

    function render() {
      const sim = engine.microbialGrowthSim(state);
      out.replaceChildren();
      const phasesPresent = [...new Set(sim.points.map((p) => p.phase))];
      const metrics = el('div', undefined, 'lab-metrics');
      metrics.append(
        badge(`Effective temp: ${sim.inputs.effectiveTempC} °C`),
        badge(sim.generationTimeMin ? `Est. generation time: ${sim.generationTimeMin} min` : 'No exponential doubling', sim.generationTimeMin ? 'ok' : 'warn'),
        badge(`Phases: ${phasesPresent.join(' -> ')}`)
      );
      const chart = drawLineChart({
        xLabel: 'Time (hours)', yLabel: 'log10(CFU / mL)',
        xMin: 0, xMax: 24, yMin: 0, yMax: 10,
        points: sim.points.map((p) => ({ x: p.hour, y: p.logCfu })),
        ariaLabel: 'Conceptual microbial growth curve across 24 hours',
      });
      out.append(metrics, chart, exportSvgButton(chart, 'bioatlas-microbial-growth.svg', isSharedFn), el('p', sim.interventionEffect, 'callout'), assumptionsBox(sim.assumptions));
    }

    immBox.append(immCtrls, immOut);
    wrap.append(ctrls, out, immBox);
    render();
    renderImmunity();
    return wrap;
  }

  const BUILDERS = Object.freeze({
    'molecular-biology': buildMolecularLab,
    inheritance: buildInheritanceLab,
    biotechnology: buildBiotechLab,
    'cell-biology': buildCellLab,
    'energy-metabolism': buildEnergyLab,
    'plant-physiology': buildPlantLab,
    cardiorespiratory: buildCardioLab,
    homeostasis: buildHomeostasisLab,
    'evolution-ecology': buildEcologyLab,
    'microbiology-applied': buildMicrobiologyLab,
  });

  function buildLab(moduleId, options = {}) {
    const engine = root.BioAtlasSimEngine;
    const builder = BUILDERS[moduleId];
    if (!engine || !builder) return null;
    const section = el('section', undefined, 'card lab-card');
    const head = el('div', undefined, 'lab-head');
    head.append(
      el('h3', 'Interactive Scientific Laboratory'),
      badge('BioAtlas LK · Mechanistic Model', 'ok')
    );
    section.append(head, builder(engine, options));
    return section;
  }

  root.BioAtlasLabs = Object.freeze({ buildLab, supportedIds: Object.freeze(Object.keys(BUILDERS)) });
})(globalThis);
