import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const source = (name) => readFile(new URL('../public/biology-academy/' + name, import.meta.url), 'utf8');
const dom = process.env.DOM_QA_PACKAGE;
const plain = (value) => JSON.parse(JSON.stringify(value));

async function loadEngine() {
  const ctx = vm.createContext({ URL, URLSearchParams, Date, Math, Set, Map, JSON });
  vm.runInContext(await source('sim-engine.js'), ctx, { filename: 'sim-engine.js' });
  return ctx.BioAtlasSimEngine;
}

test('NIE 2017 curriculum matrix reconciles to 600 periods (Unit 4 = 77, Unit 5 = 193) and all 10 lab IDs match', async () => {
  const engine = await loadEngine();
  const ctx = vm.createContext({});
  vm.runInContext(await source('content.js'), ctx);
  vm.runInContext(await source('labs.js'), ctx);
  assert.equal(engine.CURRICULUM_MATRIX.length, 10);
  assert.equal(engine.CURRICULUM_MATRIX.reduce((s, r) => s + r.periods, 0), 600);
  assert.equal(engine.CURRICULUM_MATRIX.find((r) => r.unit === '04').periods, 77);
  assert.equal(engine.CURRICULUM_MATRIX.find((r) => r.unit === '05').periods, 193);
  assert.ok(engine.CURRICULUM_MATRIX.every((r) => r.status === 'interactive-lab'), 'All 10 NIE 2017 units (600 periods) should now have interactive labs');
  assert.equal(engine.UNIT05_ANNEX.length, 6);
  assert.ok(engine.UNIT05_ANNEX.every((item) => item.status === 'interactive-lab' && Boolean(item.targetLab)), 'All 6 Unit 05 pillars should map to an interactive lab');
  const trackIds = Array.from(ctx.PowerhouseBiologyAcademy.modules, (m) => m.id).sort();
  assert.deepEqual([...ctx.BioAtlasLabs.supportedIds].sort(), trackIds);
  for (const j of engine.CROSS_LAB_JOURNEYS) {
    assert.ok(trackIds.includes(j.from), `Unknown journey source ${j.from}`);
    assert.ok(trackIds.includes(j.to), `Unknown journey target ${j.to}`);
  }
});

test('Lab 01 hard-science fixture: 3′-TAC CCG ATT-5′ and 5′-ATG GGC TAA-3′ both yield 5′-AUG GGC UAA-3′ and Met-Gly (STOP adds no amino acid)', async () => {
  const engine = await loadEngine();
  const fromTemplate = engine.transcribeAndTranslate("3'-TAC CCG ATT-5'", { strand: 'template3to5' });
  assert.equal(fromTemplate.valid, true);
  assert.equal(fromTemplate.template3to5, 'TACCCGATT');
  assert.equal(fromTemplate.coding5to3, 'ATGGGCTAA');
  assert.equal(fromTemplate.mrna5to3, 'AUGGGCUAA');
  assert.deepEqual(plain(fromTemplate.codons), ['AUG', 'GGC', 'UAA']);
  assert.deepEqual(plain(fromTemplate.polypeptide), ['Met', 'Gly']);
  assert.equal(fromTemplate.stopCodon, 'UAA');
  assert.equal(fromTemplate.translationSteps.at(-1).aminoAcid, 'STOP');
  assert.equal(fromTemplate.translationSteps.at(-1).anticodon3to5, null);

  const fromCoding = engine.transcribeAndTranslate("5'-ATG GGC TAA-3'", { strand: 'coding5to3' });
  assert.equal(fromCoding.valid, true);
  assert.equal(fromCoding.mrna5to3, 'AUGGGCUAA');
  assert.deepEqual(plain(fromCoding.polypeptide), ['Met', 'Gly']);

  // Edge cases: invalid base (U in DNA), incomplete trailing bases, absent start codon
  const bad = engine.transcribeAndTranslate('AUGGGCUAA', { strand: 'coding5to3' });
  assert.equal(bad.valid, false);
  assert.match(bad.error, /Invalid DNA base/);
  const trailing = engine.transcribeAndTranslate('ATGGGCTAAAG', { strand: 'coding5to3' });
  assert.equal(trailing.trailingBases, 'AG');
  const noStart = engine.transcribeAndTranslate('CCCGGGTTT', { strand: 'coding5to3' });
  assert.equal(noStart.hasStartCodon, false);
  assert.deepEqual(plain(noStart.polypeptide), []);
});

test('Lab 01 mutation bench accurately classifies silent, missense, nonsense, start-loss and frameshift mutations', async () => {
  const engine = await loadEngine();
  const baseSeq = 'ATG GGC TGG TAA'; // Met-Gly-Trp-STOP
  const silent = engine.mutateAndCompare(baseSeq, { strand: 'coding5to3', type: 'substitution', index: 5, base: 'A' }); // GGC -> GGA (Gly)
  assert.equal(silent.classification, 'silent');
  assert.deepEqual(plain(silent.mutated.polypeptide), ['Met', 'Gly', 'Trp']);

  const missense = engine.mutateAndCompare(baseSeq, { strand: 'coding5to3', type: 'substitution', index: 3, base: 'A' }); // GGC -> AGC (Ser)
  assert.equal(missense.classification, 'missense');
  assert.deepEqual(plain(missense.mutated.polypeptide), ['Met', 'Ser', 'Trp']);

  const nonsense = engine.mutateAndCompare(baseSeq, { strand: 'coding5to3', type: 'substitution', index: 7, base: 'A' }); // TGG -> TAG (STOP)
  assert.equal(nonsense.classification, 'nonsense');
  assert.deepEqual(plain(nonsense.mutated.polypeptide), ['Met', 'Gly']);

  const startLoss = engine.mutateAndCompare(baseSeq, { strand: 'coding5to3', type: 'substitution', index: 0, base: 'T' }); // ATG -> TTG
  assert.equal(startLoss.classification, 'start-loss');

  const ins = engine.mutateAndCompare(baseSeq, { strand: 'coding5to3', type: 'insertion', index: 4, base: 'C' });
  assert.match(ins.classification, /frameshift/);
  assert.equal(ins.firstChangedCodon, 1);
});

test('Lab 02 genetics engine validates Mendelian 1:2:1 / 3:1 / 9:3:3:1, ABO, X-linked and deterministic seeded Monte Carlo', async () => {
  const engine = await loadEngine();
  const mono = engine.monohybridCross('Aa', 'Aa', { dominance: 'complete' });
  assert.deepEqual(plain(mono.genotypeCounts), { AA: 1, Aa: 2, aa: 1 });
  assert.deepEqual(Object.values(mono.phenotypeCounts).sort((a, b) => b - a), [3, 1]);

  const inc = engine.monohybridCross('Rr', 'Rr', { dominance: 'incomplete' });
  assert.deepEqual(Object.values(inc.phenotypeCounts).sort((a, b) => b - a), [2, 1, 1]);

  const di = engine.dihybridCross('AaBb', 'AaBb');
  assert.equal(di.totalCells, 16);
  assert.deepEqual(Object.values(di.phenotypeCounts).sort((a, b) => b - a), [9, 3, 3, 1]);
  assert.ok(di.assumptions.some((a) => /linkage/i.test(a)));

  const abo = engine.aboCross('IAi', 'IBi');
  assert.deepEqual(Object.values(abo.phenotypeCounts), [1, 1, 1, 1]);
  assert.throws(() => engine.aboCross('IXi', 'ii'));

  const xl = engine.xLinkedCross('XHXh', 'XHY');
  assert.equal(xl.phenotypeCounts['Affected male'], 1);
  assert.equal(xl.phenotypeCounts['Carrier female (unaffected)'], 1);

  const runA = engine.simulateOffspring(mono.phenotypeCounts, 200, 12345);
  const runB = engine.simulateOffspring(mono.phenotypeCounts, 200, 12345);
  assert.deepEqual(plain(runA), plain(runB));
  assert.equal(runA.comparison.reduce((s, r) => s + r.observedCount, 0), 200);
});

test('Lab 03 biotechnology engine verifies restriction cut coordinates, fragment sum conservation, ligation compatibility, gel ordering and PCR counts', async () => {
  const engine = await loadEngine();
  const dna = 'ATGCGAATTCGCTAGCGGATCCCTAGAATTCTA';
  const lin = engine.restrictionDigest(dna, ['EcoRI'], { topology: 'linear' });
  assert.equal(lin.valid, true);
  assert.equal(lin.cuts.length, 2);
  assert.equal(lin.fragments.length, 3);
  assert.equal(lin.fragmentSumBp, dna.length);
  assert.equal(lin.ligationCompatible, true);

  const circ = engine.restrictionDigest(dna, ['EcoRI'], { topology: 'circular' });
  assert.equal(circ.fragments.length, 2);
  assert.equal(circ.fragmentSumBp, dna.length);

  const doubleSticky = engine.restrictionDigest(dna, ['EcoRI', 'BamHI'], { topology: 'linear' });
  assert.equal(doubleSticky.fragmentSumBp, dna.length);
  assert.equal(doubleSticky.ligationCompatible, false);

  const doubleBlunt = engine.restrictionDigest('AAATGATATCCCCGGGTTT', ['EcoRV', 'SmaI'], { topology: 'linear' });
  assert.equal(doubleBlunt.ligationCompatible, true);

  assert.ok(engine.gelMigrationDistance(5000) < engine.gelMigrationDistance(1000));
  assert.ok(engine.gelMigrationDistance(1000) < engine.gelMigrationDistance(200));

  const pcr = engine.pcrSimulate(10, { initialCopies: 1, efficiency: 1 });
  assert.equal(pcr.series[0].exactTargetIdeal, 0);
  assert.equal(pcr.series[1].exactTargetIdeal, 0);
  assert.equal(pcr.series[2].exactTargetIdeal, 2);
  assert.equal(pcr.final.idealTotal, 1024);
  assert.equal(pcr.final.exactTargetIdeal, 1004);
});

test('Lab 04 cell biology engine verifies osmosis direction/turgor, enzyme denaturation/inhibition, magnification units and chromosome/chromatid counts', async () => {
  const engine = await loadEngine();
  const turgid = engine.osmosisModel({ cellType: 'plant', cellSoluteKPa: -700, externalSoluteKPa: -200 });
  assert.equal(turgid.netDirection, 'into-cell');
  assert.equal(turgid.finalPressureKPa, 500);
  const plasm = engine.osmosisModel({ cellType: 'plant', cellSoluteKPa: -400, externalSoluteKPa: -900 });
  assert.equal(plasm.netDirection, 'out-of-cell');
  assert.equal(plasm.finalPressureKPa, 0);

  const pepsinAcid = engine.enzymeKinetics({ enzyme: 'pepsin', tempC: 37, pH: 2, substrateConc: 8 });
  const pepsinAlk = engine.enzymeKinetics({ enzyme: 'pepsin', tempC: 37, pH: 8.5, substrateConc: 8 });
  assert.ok(pepsinAcid.rate > pepsinAlk.rate * 5);
  const denatured = engine.enzymeKinetics({ enzyme: 'amylase', tempC: 65, pH: 6.8, substrateConc: 8 });
  assert.equal(denatured.rate, 0);
  const uninh = engine.enzymeKinetics({ enzyme: 'amylase', tempC: 37, pH: 6.8, substrateConc: 20, inhibitor: 'none' });
  const nonComp = engine.enzymeKinetics({ enzyme: 'amylase', tempC: 37, pH: 6.8, substrateConc: 20, inhibitor: 'non-competitive' });
  assert.ok(nonComp.rate < uninh.rate * 0.6);

  const mag = engine.magnificationCalc({ imageValue: 45, imageUnit: 'mm', actualValue: 90, actualUnit: 'um' });
  assert.equal(mag.magnification, 500);
  assert.throws(() => engine.magnificationCalc({ imageValue: 0, imageUnit: 'mm', actualValue: 10, actualUnit: 'um' }));

  const mit = engine.cellDivisionStages(4, 'mitosis');
  assert.equal(mit.find((s) => s.stage === 'Anaphase').chromosomesPerCell, 8);
  assert.equal(mit.at(-1).chromosomesPerCell, 4);
  const mei = engine.cellDivisionStages(4, 'meiosis');
  assert.equal(mei.find((s) => /End of Meiosis I/.test(s.stage)).chromosomesPerCell, 2);
  assert.equal(mei.find((s) => /End of Meiosis I/.test(s.stage)).chromatidsPerCell, 4);
  assert.equal(mei.at(-1).chromosomesPerCell, 2);
  assert.equal(mei.at(-1).chromatidsPerCell, 2);
});

test('Labs 05–10 verify limiting factors, carbon balance, transpiration, cardiac valves/Bohr shift, negative-feedback signs, ecology & microbial growth', async () => {
  const engine = await loadEngine();

  // Lab 05
  const lowLight = engine.photosynthesisRate({ lightIntensity: 5, co2Ppm: 800, tempC: 25, pathway: 'C3' });
  assert.match(lowLight.limitingFactor, /Light/i);
  const c3WarmLowCo2 = engine.photosynthesisRate({ lightIntensity: 90, co2Ppm: 150, tempC: 34, pathway: 'C3' });
  const c4WarmLowCo2 = engine.photosynthesisRate({ lightIntensity: 90, co2Ppm: 150, tempC: 34, pathway: 'C4' });
  assert.ok(c4WarmLowCo2.rate > c3WarmLowCo2.rate);
  for (const mode of ['aerobic', 'anaerobic-lactate', 'anaerobic-ethanol']) {
    const led = engine.respirationLedger({ mode, glucoseMoles: 2 });
    assert.equal(led.carbonIn, led.carbonOut);
  }

  // Lab 06
  const calm = engine.transpirationModel({ light: 80, wind: 10, humidity: 50, tempC: 28, soilWater: 80 });
  const windy = engine.transpirationModel({ light: 80, wind: 80, humidity: 50, tempC: 28, soilWater: 80 });
  const humid = engine.transpirationModel({ light: 80, wind: 10, humidity: 92, tempC: 28, soilWater: 80 });
  const drought = engine.transpirationModel({ light: 80, wind: 40, humidity: 50, tempC: 28, soilWater: 10 });
  assert.ok(windy.rateRelative > calm.rateRelative);
  assert.ok(humid.rateRelative < calm.rateRelative);
  assert.ok(drought.stomatalAperturePct < 25);
  assert.ok(calm.assumptions.some((a) => /SIMULATED - NOT MEASURED/.test(a)));

  // Lab 07
  for (const phase of ['atrial-systole', 'ventricular-systole', 'joint-diastole']) {
    const cyc = engine.cardiacCycle({ phase, heartRateBpm: 75, strokeVolumeMl: 70 });
    assert.equal(cyc.cardiacOutputLMin, 5.25);
    assert.equal(cyc.valveInvariantOk, true);
  }
  const pulArt = engine.RBC_CIRCUIT.find((s) => s.location === 'Pulmonary Artery');
  const pulVein = engine.RBC_CIRCUIT.find((s) => s.location === 'Pulmonary Vein');
  assert.equal(pulArt.oxygenated, false);
  assert.equal(pulVein.oxygenated, true);
  const restBohr = engine.oxygenDissociationCurve({ pCO2KPa: 4.5 });
  const exerBohr = engine.oxygenDissociationCurve({ pCO2KPa: 8.0 });
  assert.ok(exerBohr.p50KPa > restBohr.p50KPa);
  assert.ok(exerBohr.unloadedPct > restBohr.unloadedPct);

  // Lab 08
  for (const system of ['thermoregulation', 'blood-glucose', 'osmoregulation']) {
    assert.equal(engine.negativeFeedback({ system, perturbation: 2 }).responseSign, -1);
    assert.equal(engine.negativeFeedback({ system, perturbation: -2 }).responseSign, 1);
    assert.equal(engine.negativeFeedback({ system, perturbation: 0 }).responseSign, 0);
  }
  assert.equal(engine.ACTION_POTENTIAL_STAGES[0].mv, -70);
  assert.equal(engine.ACTION_POTENTIAL_STAGES[2].mv, 30);

  // Lab 09
  const pyr = engine.trophicEnergyFlow({ producerEnergyKJ: 10000, efficiencyPct: 10, levels: 4 });
  assert.deepEqual(plain(pyr.trophicLevels.map((t) => t.energyKJ)), [10000, 1000, 100, 10]);
  const hw = engine.naturalSelectionSim({ initialP: 0.35, fitnessAA: 1, fitnessAa: 1, fitnessaa: 1, generations: 15 });
  assert.equal(hw.isHardyWeinberg, true);
  assert.equal(hw.finalP, 0.35);
  const sel = engine.naturalSelectionSim({ initialP: 0.35, fitnessAA: 1, fitnessAa: 1, fitnessaa: 0.4, generations: 25 });
  assert.ok(sel.finalP > 0.35 && sel.finalP <= 1);

  // Lab 10
  const normal = engine.microbialGrowthSim({ tempC: 35, pH: 7, nutrients: 80, intervention: 'none', hours: 24 });
  const phases = new Set(normal.points.map((p) => p.phase));
  assert.ok(phases.has('Lag') && phases.has('Log (Exponential)'));
  const sterile = engine.microbialGrowthSim({ tempC: 35, pH: 7, nutrients: 80, intervention: 'autoclave', hours: 24 });
  assert.equal(sterile.points.at(-1).logCfu, 0);
  assert.ok(normal.assumptions.some((a) => /never culture unknown organisms/i.test(a)));
});

test('Full Biology Academy DOM renders interactive Lab 01, distinguishes blank vs zero self-mark, and keeps print output clean', { skip: !dom }, async () => {
  const { parseHTML } = await import(pathToFileURL(dom).href);
  const { document, window } = parseHTML(await source('index.html'));
  const location = new URL('https://example.test/biology-academy/');
  const context = vm.createContext({ document, window, location, URL, URLSearchParams, history: { pushState() {} } });
  for (const file of ['content.js', 'sim-engine.js', 'labs.js', 'academy.js']) {
    vm.runInContext(await source(file), context, { filename: file });
  }
  const poly = document.querySelector('[data-lab-output="polypeptide"]');
  assert.ok(poly, 'Lab 01 polypeptide readout should render');
  assert.match(poly.textContent, /Met – Gly.*STOP at UAA/);

  // Self-mark starts blank (unmarked), distinct from deliberate 0/3
  const status = document.querySelector('[data-self-mark-status]');
  assert.match(status.textContent, /not recorded \(blank/i);
  document.querySelector('[data-record-self-mark]').click();
  assert.match(status.textContent, /0\/3 \(genuine zero recorded\)/);

  // Print blank question sheet still strips learner drafts, first lost mark, and correct answers
  document.querySelector('#lesson textarea').value = 'synthetic private structured draft';
  document.querySelector('#molecular-biology-first-lost').value = 'synthetic private lost mark';
  const paper = document.querySelector('.academy-paper');
  window.dispatchEvent(new window.Event('beforeprint'));
  assert.match(paper.textContent, /Blank question sheet/);
  assert.doesNotMatch(paper.textContent, /synthetic private|Correct answer:/);

  // Rapid 10-Lab Exam Sprint preserves blank (unmarked) vs genuine zero
  const sprintStatus = document.querySelector('[data-sprint-summary]');
  assert.ok(sprintStatus, 'Rapid Exam Sprint panel should render');
  assert.match(sprintStatus.textContent, /not recorded \(blank/i);
  document.querySelector('[data-grade-sprint]').click();
  assert.match(sprintStatus.textContent, /0 answered — blank is distinct from 0\/10/);
});

test('Unit 05 Expansion A–D: Menstrual cycle positive-feedback switch & hCG rescue, Sarcomere constant A-band & rigor mortis, Adaptive immunity clonal specificity, and GI bile non-enzymatic rule', async () => {
  const engine = await loadEngine();

  // A. Menstrual Cycle (Human Reproduction)
  const day13 = engine.menstrualCycleModel({ day: 13, fertilized: false });
  const day6 = engine.menstrualCycleModel({ day: 6, fertilized: false });
  assert.equal(day13.feedbackMode, 'positive-feedback-switch');
  assert.ok(day13.current.lh > day6.current.lh * 4, 'LH surge on Day 13 must strongly exceed follicular baseline');
  const day27NoFert = engine.menstrualCycleModel({ day: 27, fertilized: false });
  const day27Fert = engine.menstrualCycleModel({ day: 27, fertilized: true });
  assert.equal(day27Fert.feedbackMode, 'corpus-luteum-rescue');
  assert.ok(day27Fert.current.progesterone > day27NoFert.current.progesterone + 40);
  assert.ok(day27Fert.current.endometriumMm > day27NoFert.current.endometriumMm);

  // B. Sliding Filament Sarcomere (Support & Movement)
  const s0 = engine.sarcomereModel({ contractionPct: 0, ca2Present: true, atpPresent: true });
  const s50 = engine.sarcomereModel({ contractionPct: 50, ca2Present: true, atpPresent: true });
  const s100 = engine.sarcomereModel({ contractionPct: 100, ca2Present: true, atpPresent: true });
  assert.equal(s0.aBandUm, 1.60);
  assert.equal(s50.aBandUm, 1.60);
  assert.equal(s100.aBandUm, 1.60);
  assert.ok(s0.sarcomereLengthUm > s50.sarcomereLengthUm && s50.sarcomereLengthUm > s100.sarcomereLengthUm);
  assert.ok(s0.iBandTotalUm > s50.iBandTotalUm && s50.iBandTotalUm > s100.iBandTotalUm);
  assert.ok(s0.hZoneUm > s50.hZoneUm && s100.hZoneUm === 0);
  const rigor = engine.sarcomereModel({ contractionPct: 30, ca2Present: true, atpPresent: false });
  assert.equal(rigor.stateCode, 'rigor-mortis');
  const relaxed = engine.sarcomereModel({ contractionPct: 80, ca2Present: false, atpPresent: true });
  assert.equal(relaxed.stateCode, 'relaxed');
  assert.equal(relaxed.effectivePct, 0);

  // C. Adaptive Immunity Kinetics (Immunity & Defence)
  const imm = engine.immuneResponseModel({ secondExposureDay: 28, includeAntigenB: true, vaccinated: true });
  assert.ok(imm.secondaryLagDays < imm.primaryLagDays);
  assert.ok(imm.secondaryPeakLogA > imm.primaryPeakLogA + 1.5);
  assert.equal(imm.specificityVerified, true);
  assert.ok(imm.secondaryPeakLogA > imm.primaryPeakLogB + 1.5);
  assert.equal(imm.matrix.length, 4);

  // D. Human GI Tract Digestion & pH (Human Nutrition)
  const stomach = engine.digestionTransitModel({ meal: 'protein', stageIndex: 1 });
  const duodenum = engine.digestionTransitModel({ meal: 'lipid', stageIndex: 2 });
  assert.ok(stomach.stage.pH < 2.5);
  assert.ok(duodenum.stage.pH > 7.5);
  assert.equal(duodenum.bileContainsEnzymes, false);
  const bileRx = duodenum.activeReactions.find((r) => /bile/i.test(r.enzyme));
  assert.ok(bileRx && bileRx.physicalOnly === true);
});

test('Pedigree deduction engine refutes impossible modes and 10-Lab Rapid Exam Sprint preserves blank vs genuine zero', async () => {
  const engine = await loadEngine();

  const caseADom = engine.pedigreeAnalysisModel('autosomal-recessive', 'autosomal-dominant');
  const caseAXR = engine.pedigreeAnalysisModel('autosomal-recessive', 'x-linked-recessive');
  const caseAAR = engine.pedigreeAnalysisModel('autosomal-recessive', 'autosomal-recessive');
  assert.equal(caseADom.evaluation.consistent, false);
  assert.equal(caseAXR.evaluation.consistent, false);
  assert.equal(caseAAR.evaluation.consistent, true);

  const caseBXD = engine.pedigreeAnalysisModel('autosomal-dominant', 'x-linked-dominant');
  assert.equal(caseBXD.evaluation.consistent, false);
  assert.match(caseBXD.evaluation.reason, /Y chromosome|male-to-male/i);

  const caseCXR = engine.pedigreeAnalysisModel('x-linked-recessive', 'x-linked-recessive');
  assert.equal(caseCXR.evaluation.consistent, true);

  // Rapid Exam Sprint scoring honesty
  const blank = engine.scoreExamSprint({});
  assert.equal(blank.correct, null);
  assert.equal(blank.answered, 0);
  const wrongAll = {};
  const rightAll = {};
  for (const q of engine.EXAM_SPRINT_BANK) {
    wrongAll[q.id] = (q.answerIndex + 1) % q.options.length;
    rightAll[q.id] = q.answerIndex;
  }
  const zero = engine.scoreExamSprint(wrongAll);
  assert.equal(zero.correct, 0);
  assert.equal(zero.pct, 0);
  assert.ok(zero.missedLabIds.length >= 8);
  const perfect = engine.scoreExamSprint(rightAll);
  assert.equal(perfect.correct, 10);
  assert.equal(perfect.pct, 100);
  assert.deepEqual(plain(perfect.missedLabIds), []);
});
