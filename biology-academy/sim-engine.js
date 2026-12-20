/* BioAtlas LK — Deterministic Scientific Simulation Engine (NIE A/L Biology 2017 Baseline)
 * Zero-DOM pure scientific models shared by Biology Academy labs and automated scientific tests.
 * All simulated numbers represent transparent educational models, never clinical or empirical lab measurements.
 */
((root) => {
  'use strict';

  const MODEL_VERSION = 'bioatlas-sim-v2.0.0';

  const CURRICULUM_MATRIX = Object.freeze([
    { unit: '01', title: 'Introduction to Biology', periods: 5, labId: 'cell-biology', status: 'interactive-lab', coverageNote: 'Scientific method, magnification, units & measurement integrated into Lab 04.' },
    { unit: '02', title: 'Chemical and Cellular Basis of Life', periods: 85, labId: 'cell-biology', secondaryLabId: 'energy-metabolism', status: 'interactive-lab', coverageNote: 'Osmosis, enzyme kinetics, cell division (Lab 04) + photosynthesis & respiration (Lab 05).' },
    { unit: '03', title: 'Evolution and Diversity of Organisms', periods: 61, labId: 'evolution-ecology', status: 'interactive-lab', coverageNote: 'Natural selection allele-frequency model, Hardy-Weinberg & classification cues (Lab 09).' },
    { unit: '04', title: 'Plant Form and Function', periods: 77, labId: 'plant-physiology', status: 'interactive-lab', coverageNote: 'NIE 2017 p. vi verified 77 periods. Transpiration potometer, guard cells, xylem/phloem (Lab 06).' },
    { unit: '05', title: 'Animal Form and Function', periods: 193, labId: 'cardiorespiratory', secondaryLabId: 'homeostasis', status: 'interactive-lab', coverageNote: 'Largest unit (193 periods, 32.2% of syllabus). All 6 Unit 05 pillars now interactive: circulation/gas exchange (Lab 07), nervous/endocrine/renal homeostasis + menstrual hormones + sliding-filament sarcomere (Lab 08), GI digestion transit (Lab 04), and adaptive immunity kinetics (Lab 10).' },
    { unit: '06', title: 'Genetics', periods: 22, labId: 'inheritance', status: 'interactive-lab', coverageNote: 'Monohybrid, dihybrid, incomplete/codominance, ABO, X-linked, seeded Monte Carlo & interactive Pedigree deduction explorer (Lab 02).' },
    { unit: '07', title: 'Molecular Biology and Recombinant DNA Technology', periods: 42, labId: 'molecular-biology', secondaryLabId: 'biotechnology', status: 'interactive-lab', coverageNote: 'DNA->mRNA->polypeptide & mutation bench (Lab 01) + restriction digest, PCR & gel electrophoresis (Lab 03).' },
    { unit: '08', title: 'Environmental Biology', periods: 41, labId: 'evolution-ecology', status: 'interactive-lab', coverageNote: 'Sri Lankan Ecosystems Atlas, trophic energy transfer & perturbation reasoning (Lab 09).' },
    { unit: '09', title: 'Microbiology', periods: 50, labId: 'microbiology-applied', status: 'interactive-lab', coverageNote: 'Microbial growth curve phases, sterilization/disinfection controls & adaptive immunity response (Lab 10).' },
    { unit: '10', title: 'Applied Biology', periods: 24, labId: 'microbiology-applied', status: 'interactive-lab', coverageNote: 'Fermentation, food preservation, vaccination & applied Sri Lankan biotechnology contexts (Lab 10).' },
  ]);

  const UNIT05_ANNEX = Object.freeze([
    { competency: 'Circulation & Gas Exchange', status: 'interactive-lab', targetLab: 'cardiorespiratory', summary: 'Synchronized cardiac cycle (with live Play/Pause BPM playback), valves, cardiac output, RBC circuit & Bohr dissociation curve.' },
    { competency: 'Nervous, Endocrine & Renal Homeostasis', status: 'interactive-lab', targetLab: 'homeostasis', summary: 'Action potential stage playback, negative feedback loops for temperature, blood glucose & ADH osmoregulation.' },
    { competency: 'Human Nutrition & Digestion', status: 'interactive-lab', targetLab: 'cell-biology', summary: 'Interactive GI tract pH & enzyme transit map (Mouth -> Stomach -> Duodenum -> Ileum) distinguishing physical bile emulsification from enzymatic hydrolysis.' },
    { competency: 'Immunity & Defence Mechanisms', status: 'interactive-lab', targetLab: 'microbiology-applied', summary: 'Primary vs secondary antibody titre kinetics SVG (IgM/IgG lag, peak & clonal specificity to Antigen B) + 2x2 Active/Passive immunity verifier.' },
    { competency: 'Support, Movement & Skeletal Muscle', status: 'interactive-lab', targetLab: 'homeostasis', summary: 'Interactive Sliding Filament sarcomere SVG with Ca2+ & ATP toggles (rigor mortis vs relaxation) proving constant A-band and shortening I-band/H-zone.' },
    { competency: 'Human Reproduction & Development', status: 'interactive-lab', targetLab: 'homeostasis', summary: '28-day synchronized Menstrual Cycle 4-hormone SVG (FSH, LH, Oestrogen, Progesterone + endometrium) with Day 12-14 positive-feedback switch & hCG rescue toggle.' },
  ]);

  const CROSS_LAB_JOURNEYS = Object.freeze([
    { id: 'gene-to-trait', title: 'Gene to Trait', from: 'molecular-biology', to: 'inheritance', summary: 'Trace a DNA mutation to an altered polypeptide in Lab 01, then test allele segregation & pedigree inheritance in Lab 02.' },
    { id: 'molecular-tools', title: 'Molecular Tools', from: 'molecular-biology', to: 'biotechnology', summary: 'Send your edited DNA sequence from Lab 01 directly into the Lab 03 restriction digest & gel simulator.' },
    { id: 'water-pathway', title: 'Water Pathway', from: 'cell-biology', to: 'plant-physiology', summary: 'Connect cellular osmosis & water potential (Lab 04) to guard cells and transpiration pull (Lab 06).' },
    { id: 'energy-continuum', title: 'Energy Continuum', from: 'energy-metabolism', to: 'evolution-ecology', summary: 'Follow photosynthetic carbon fixation (Lab 05) into Sri Lankan trophic energy pyramids (Lab 09).' },
    { id: 'oxygen-to-atp', title: 'Oxygen to ATP', from: 'cardiorespiratory', to: 'energy-metabolism', summary: 'Trace alveolar O2 loading & Bohr unloading (Lab 07) into mitochondrial oxidative phosphorylation (Lab 05).' },
    { id: 'homeostasis-loop', title: 'Water Homeostasis', from: 'homeostasis', to: 'cell-biology', summary: 'Perturb plasma water potential with ADH in Lab 08 and inspect cellular osmotic & GI digestion contexts in Lab 04.' },
    { id: 'biology-in-context', title: 'Microbes, Immunity & Biotech', from: 'microbiology-applied', to: 'biotechnology', summary: 'Connect microbial control & vaccination antibody kinetics (Lab 10) to recombinant DNA applications (Lab 03).' },
  ]);

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function round(value, digits = 2) {
    const factor = Math.pow(10, digits);
    return Math.round(value * factor) / factor;
  }

  function createRng(seed = 2027) {
    let state = (Number(seed) >>> 0) || 1;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* =========================================================================
   * LAB 01 — MOLECULAR BIOLOGY MASTER LAB (Unit 07)
   * ========================================================================= */
  const CODON_TABLE = Object.freeze({
    UUU: ['Phe', 'Phenylalanine'], UUC: ['Phe', 'Phenylalanine'],
    UUA: ['Leu', 'Leucine'], UUG: ['Leu', 'Leucine'],
    CUU: ['Leu', 'Leucine'], CUC: ['Leu', 'Leucine'], CUA: ['Leu', 'Leucine'], CUG: ['Leu', 'Leucine'],
    AUU: ['Ile', 'Isoleucine'], AUC: ['Ile', 'Isoleucine'], AUA: ['Ile', 'Isoleucine'],
    AUG: ['Met', 'Methionine (Start)'],
    GUU: ['Val', 'Valine'], GUC: ['Val', 'Valine'], GUA: ['Val', 'Valine'], GUG: ['Val', 'Valine'],
    UCU: ['Ser', 'Serine'], UCC: ['Ser', 'Serine'], UCA: ['Ser', 'Serine'], UCG: ['Ser', 'Serine'],
    CCU: ['Pro', 'Proline'], CCC: ['Pro', 'Proline'], CCA: ['Pro', 'Proline'], CCG: ['Pro', 'Proline'],
    ACU: ['Thr', 'Threonine'], ACC: ['Thr', 'Threonine'], ACA: ['Thr', 'Threonine'], ACG: ['Thr', 'Threonine'],
    GCU: ['Ala', 'Alanine'], GCC: ['Ala', 'Alanine'], GCA: ['Ala', 'Alanine'], GCG: ['Ala', 'Alanine'],
    UAU: ['Tyr', 'Tyrosine'], UAC: ['Tyr', 'Tyrosine'],
    UAA: ['STOP', 'Stop codon (ochre)'], UAG: ['STOP', 'Stop codon (amber)'],
    CAU: ['His', 'Histidine'], CAC: ['His', 'Histidine'],
    CAA: ['Gln', 'Glutamine'], CAG: ['Gln', 'Glutamine'],
    AAU: ['Asn', 'Asparagine'], AAC: ['Asn', 'Asparagine'],
    AAA: ['Lys', 'Lysine'], AAG: ['Lys', 'Lysine'],
    GAU: ['Asp', 'Aspartic acid'], GAC: ['Asp', 'Aspartic acid'],
    GAA: ['Glu', 'Glutamic acid'], GAG: ['Glu', 'Glutamic acid'],
    UGU: ['Cys', 'Cysteine'], UGC: ['Cys', 'Cysteine'],
    UGA: ['STOP', 'Stop codon (opal)'], UGG: ['Trp', 'Tryptophan'],
    CGU: ['Arg', 'Arginine'], CGC: ['Arg', 'Arginine'], CGA: ['Arg', 'Arginine'], CGG: ['Arg', 'Arginine'],
    AGU: ['Ser', 'Serine'], AGC: ['Ser', 'Serine'],
    AGA: ['Arg', 'Arginine'], AGG: ['Arg', 'Arginine'],
    GGU: ['Gly', 'Glycine'], GGC: ['Gly', 'Glycine'], GGA: ['Gly', 'Glycine'], GGG: ['Gly', 'Glycine'],
  });

  const DNA_COMP = Object.freeze({ A: 'T', T: 'A', C: 'G', G: 'C' });
  const DNA_TO_RNA_COMP = Object.freeze({ A: 'U', T: 'A', C: 'G', G: 'C' });
  const RNA_COMP = Object.freeze({ A: 'U', U: 'A', C: 'G', G: 'C' });

  function cleanDna(raw) {
    if (typeof raw !== 'string') return { valid: false, sequence: '', invalidChars: ['(non-string)'], error: 'Enter a DNA sequence using A, T, C and G.' };
    const stripped = raw.toUpperCase().replace(/3['′]|5['′]|[\s\-–—]/g, '');
    if (!stripped.length) return { valid: false, sequence: '', invalidChars: [], error: 'Enter at least 3 DNA bases (A, T, C, G).' };
    const invalid = [...new Set(stripped.split('').filter((ch) => !DNA_COMP[ch]))];
    if (invalid.length) {
      return {
        valid: false,
        sequence: stripped,
        invalidChars: invalid,
        error: `Invalid DNA base(s): ${invalid.join(', ')}. Use only A, T, C and G (uracil U occurs in RNA, not DNA).`,
      };
    }
    if (stripped.length > 300) {
      return { valid: false, sequence: stripped.slice(0, 300), invalidChars: [], error: 'Keep sequence length at or below 300 bases in this interactive lab.' };
    }
    return { valid: true, sequence: stripped, invalidChars: [], error: null };
  }

  function groupTriplets(seq, offset = 0) {
    const trimmed = seq.slice(offset);
    const triplets = [];
    for (let i = 0; i + 3 <= trimmed.length; i += 3) triplets.push(trimmed.slice(i, i + 3));
    const trailing = trimmed.slice(triplets.length * 3);
    return { triplets, trailing };
  }

  function transcribeAndTranslate(rawSeq, { strand = 'template3to5', readingFrame = 0 } = {}) {
    const parsed = cleanDna(rawSeq);
    if (!parsed.valid) return { valid: false, error: parsed.error, invalidChars: parsed.invalidChars };
    const frame = [0, 1, 2].includes(Number(readingFrame)) ? Number(readingFrame) : 0;
    const seq = parsed.sequence;
    let template3to5;
    let coding5to3;
    let mrna5to3;
    if (strand === 'coding5to3') {
      coding5to3 = seq;
      template3to5 = seq.split('').map((b) => DNA_COMP[b]).join('');
      mrna5to3 = seq.replace(/T/g, 'U');
    } else {
      template3to5 = seq;
      coding5to3 = seq.split('').map((b) => DNA_COMP[b]).join('');
      mrna5to3 = seq.split('').map((b) => DNA_TO_RNA_COMP[b]).join('');
    }
    const { triplets: codons, trailing: trailingBases } = groupTriplets(mrna5to3, frame);
    const startIndex = codons.indexOf('AUG');
    const multipleStarts = codons.filter((c) => c === 'AUG').length > 1;
    const translationSteps = [];
    const polypeptide = [];
    let stopCodon = null;
    let stopIndex = -1;
    if (startIndex >= 0) {
      for (let i = startIndex; i < codons.length; i += 1) {
        const codon = codons[i];
        const entry = CODON_TABLE[codon];
        const anticodon3to5 = codon.split('').map((b) => RNA_COMP[b]).join('');
        if (entry[0] === 'STOP') {
          stopCodon = codon;
          stopIndex = i;
          translationSteps.push({
            codonIndex: i,
            codon,
            anticodon3to5: null,
            aminoAcid: 'STOP',
            fullName: entry[1],
            note: 'Release factor binds stop codon; no tRNA anticodon or amino acid is added.',
          });
          break;
        }
        polypeptide.push(entry[0]);
        translationSteps.push({
          codonIndex: i,
          codon,
          anticodon3to5,
          aminoAcid: entry[0],
          fullName: i === startIndex ? 'Methionine (Start)' : (entry[0] === 'Met' ? 'Methionine (internal)' : entry[1]),
          note: i === startIndex
            ? 'Initiation: ribosome binds 5′ mRNA and pairs AUG with initiator tRNA carrying Met.'
            : `Elongation: tRNA anticodon 3′-${anticodon3to5}-5′ pairs with 5′-${codon}-3′, adding ${entry[0]}.`,
        });
      }
    }
    const hydrogenBonds = template3to5.split('').reduce((sum, b) => sum + (b === 'G' || b === 'C' ? 3 : 2), 0);
    const gcPercent = round((template3to5.split('').filter((b) => b === 'G' || b === 'C').length / template3to5.length) * 100, 1);
    const assumptions = [
      'Direct exon-only prokaryotic/mature-mRNA reading model (intron splicing & 5′ cap/poly-A tail shown conceptually in eukaryotic notes).',
      'Translation begins at the first in-frame AUG codon and terminates at UAA, UAG or UGA without adding an amino acid for the stop codon.',
    ];
    return {
      valid: true,
      modelVersion: MODEL_VERSION,
      strandMode: strand === 'coding5to3' ? 'coding5to3' : 'template3to5',
      readingFrame: frame,
      template3to5,
      coding5to3,
      mrna5to3,
      codons,
      trailingBases,
      startIndex,
      stopIndex,
      stopCodon,
      hasStartCodon: startIndex >= 0,
      hasStopCodon: stopIndex >= 0,
      multipleStarts,
      polypeptide,
      translationSteps,
      hydrogenBonds,
      gcPercent,
      assumptions,
    };
  }

  function mutateAndCompare(rawSeq, { strand = 'template3to5', type = 'substitution', index = 0, base = 'A' } = {}) {
    const ref = transcribeAndTranslate(rawSeq, { strand });
    if (!ref.valid) return { valid: false, error: ref.error };
    const cleanBase = String(base || '').toUpperCase();
    const seq = strand === 'coding5to3' ? ref.coding5to3 : ref.template3to5;
    const pos = clamp(Math.floor(Number(index) || 0), 0, Math.max(0, seq.length - 1));
    if ((type === 'substitution' || type === 'insertion') && !DNA_COMP[cleanBase]) {
      return { valid: false, error: 'Mutation base must be A, T, C or G.' };
    }
    let mutatedSeq;
    if (type === 'insertion') {
      mutatedSeq = seq.slice(0, pos) + cleanBase + seq.slice(pos);
    } else if (type === 'deletion') {
      if (seq.length <= 3) return { valid: false, error: 'Sequence is too short for deletion.' };
      mutatedSeq = seq.slice(0, pos) + seq.slice(pos + 1);
    } else {
      mutatedSeq = seq.slice(0, pos) + cleanBase + seq.slice(pos + 1);
    }
    const mut = transcribeAndTranslate(mutatedSeq, { strand });
    if (!mut.valid) return { valid: false, error: mut.error };

    let classification = 'no-change';
    let summary = 'The mutated sequence matches the reference.';
    if (mutatedSeq !== seq) {
      const samePoly = JSON.stringify(ref.polypeptide) === JSON.stringify(mut.polypeptide);
      if (type === 'insertion' || type === 'deletion') {
        if (ref.hasStartCodon && !mut.hasStartCodon) {
          classification = 'start-loss';
          summary = 'Indel disrupted the AUG start codon, preventing normal translation initiation.';
        } else if (mut.hasStopCodon && ref.hasStopCodon && mut.polypeptide.length < ref.polypeptide.length) {
          classification = 'frameshift-nonsense';
          summary = `Frameshift altered downstream codons and created a premature stop (${mut.stopCodon}), truncating the polypeptide from ${ref.polypeptide.length} to ${mut.polypeptide.length} amino acid(s).`;
        } else {
          classification = 'frameshift';
          summary = 'Single-base indel shifted the triplet reading frame downstream of the mutation site, altering subsequent codons.';
        }
      } else if (ref.hasStartCodon && !mut.hasStartCodon) {
        classification = 'start-loss';
        summary = 'Substitution destroyed the AUG start codon.';
      } else if (samePoly && ref.hasStopCodon === mut.hasStopCodon) {
        classification = 'silent';
        summary = 'Silent (synonymous) substitution: the genetic code is degenerate, so the new codon encodes the same amino acid.';
      } else if (mut.hasStopCodon && mut.polypeptide.length < ref.polypeptide.length) {
        classification = 'nonsense';
        summary = `Nonsense substitution: introduced a premature stop codon (${mut.stopCodon}), shortening the polypeptide from ${ref.polypeptide.length} to ${mut.polypeptide.length} residue(s).`;
      } else if (ref.hasStopCodon && !mut.hasStopCodon) {
        classification = 'readthrough';
        summary = 'Substitution abolished the stop codon, causing translation readthrough.';
      } else {
        classification = 'missense';
        summary = 'Missense substitution: changed an amino acid in the polypeptide. Actual phenotypic impact depends on protein folding and cellular context.';
      }
    }
    let firstChangedCodon = -1;
    const maxCodons = Math.max(ref.codons.length, mut.codons.length);
    for (let i = 0; i < maxCodons; i += 1) {
      if (ref.codons[i] !== mut.codons[i]) {
        firstChangedCodon = i;
        break;
      }
    }
    return {
      valid: true,
      mutation: { type, index: pos, base: type === 'deletion' ? null : cleanBase },
      reference: ref,
      mutated: mut,
      classification,
      firstChangedCodon,
      summary,
    };
  }

  /* =========================================================================
   * LAB 02 — GENETICS AND INHERITANCE STUDIO (Unit 06)
   * ========================================================================= */
  function normalizeMonohybridGenotype(g) {
    const clean = String(g || '').trim();
    if (!/^[A-Za-z]{2}$/.test(clean) || clean[0].toLowerCase() !== clean[1].toLowerCase()) {
      throw new RangeError('Monohybrid genotype must be two alleles of one gene, e.g. AA, Aa, or aa.');
    }
    const chars = clean.split('');
    return chars.sort((a, b) => (a === a.toUpperCase() && b !== b.toUpperCase() ? -1 : b === b.toUpperCase() && a !== a.toUpperCase() ? 1 : 0)).join('');
  }

  function monohybridCross(p1Raw, p2Raw, { dominance = 'complete' } = {}) {
    const p1 = normalizeMonohybridGenotype(p1Raw);
    const p2 = normalizeMonohybridGenotype(p2Raw);
    const g1 = [p1[0], p1[1]];
    const g2 = [p2[0], p2[1]];
    const domChar = p1[0].toUpperCase();
    const recChar = p1[0].toLowerCase();
    const cells = [];
    const genotypeCounts = {};
    const phenotypeCounts = {};
    const phenoOf = (geno) => {
      if (dominance === 'incomplete') {
        if (geno === domChar + domChar) return 'Homozygous dominant (e.g. Red)';
        if (geno === recChar + recChar) return 'Homozygous recessive (e.g. White)';
        return 'Intermediate heterozygote (e.g. Pink)';
      }
      if (dominance === 'codominance') {
        if (geno === domChar + domChar) return `Pure ${domChar} trait`;
        if (geno === recChar + recChar) return `Pure ${recChar} trait`;
        return `Both ${domChar} and ${recChar} expressed together`;
      }
      return geno.includes(domChar) ? `Dominant (${domChar}_)` : `Recessive (${recChar}${recChar})`;
    };
    for (const a of g1) {
      const row = [];
      for (const b of g2) {
        const geno = normalizeMonohybridGenotype(a + b);
        const pheno = phenoOf(geno);
        row.push({ genotype: geno, phenotype: pheno });
        genotypeCounts[geno] = (genotypeCounts[geno] || 0) + 1;
        phenotypeCounts[pheno] = (phenotypeCounts[pheno] || 0) + 1;
      }
      cells.push(row);
    }
    return {
      model: 'monohybrid',
      dominance,
      parents: [p1, p2],
      gametes: [g1, g2],
      grid: cells,
      totalCells: 4,
      genotypeCounts,
      phenotypeCounts,
      assumptions: ['Single autosomal diploid locus, equal gamete viability, random fertilization, and complete penetrance.'],
    };
  }

  function dihybridCross(p1Raw = 'AaBb', p2Raw = 'AaBb') {
    const clean = (s) => {
      const str = String(s || '').trim();
      if (!/^[A-Za-z]{4}$/.test(str)) throw new RangeError('Dihybrid genotype must have 4 alleles, e.g. AaBb.');
      return normalizeMonohybridGenotype(str.slice(0, 2)) + normalizeMonohybridGenotype(str.slice(2, 4));
    };
    const p1 = clean(p1Raw);
    const p2 = clean(p2Raw);
    const makeGametes = (p) => [p[0] + p[2], p[0] + p[3], p[1] + p[2], p[1] + p[3]];
    const g1 = makeGametes(p1);
    const g2 = makeGametes(p2);
    const dom1 = p1[0].toUpperCase();
    const dom2 = p1[2].toUpperCase();
    const grid = [];
    const genotypeCounts = {};
    const phenotypeCounts = {};
    for (const x of g1) {
      const row = [];
      for (const y of g2) {
        const geno = normalizeMonohybridGenotype(x[0] + y[0]) + normalizeMonohybridGenotype(x[1] + y[1]);
        const ph = `${geno.slice(0, 2).includes(dom1) ? dom1 + '_' : dom1.toLowerCase().repeat(2)} ${geno.slice(2, 4).includes(dom2) ? dom2 + '_' : dom2.toLowerCase().repeat(2)}`;
        row.push({ genotype: geno, phenotype: ph });
        genotypeCounts[geno] = (genotypeCounts[geno] || 0) + 1;
        phenotypeCounts[ph] = (phenotypeCounts[ph] || 0) + 1;
      }
      grid.push(row);
    }
    return {
      model: 'dihybrid',
      parents: [p1, p2],
      gametes: [g1, g2],
      grid,
      totalCells: 16,
      genotypeCounts,
      phenotypeCounts,
      assumptions: [
        'Assumes unlinked genes on separate chromosomes (independent assortment) and complete dominance at both loci.',
        'Model warning: autosomal gene linkage, crossing over, or epistasis invalidates the naive 9:3:3:1 expectation.',
      ],
    };
  }

  const ABO_ORDER = Object.freeze({ IA: 0, IB: 1, i: 2 });
  function parseAbo(genotype) {
    const valid = ['IAIA', 'IAi', 'IBIB', 'IBi', 'IAIB', 'ii'];
    if (!valid.includes(genotype)) throw new RangeError(`Unsupported ABO genotype "${genotype}". Use one of: ${valid.join(', ')}.`);
    if (genotype === 'ii') return ['i', 'i'];
    if (genotype.endsWith('i')) return [genotype.slice(0, 2), 'i'];
    return [genotype.slice(0, 2), genotype.slice(2, 4)];
  }
  function aboPhenotype(a, b) {
    const pair = [a, b].sort((x, y) => ABO_ORDER[x] - ABO_ORDER[y]);
    const key = pair.join('');
    if (key === 'IAIB') return 'Blood Group AB (codominant)';
    if (key === 'ii') return 'Blood Group O';
    return key.includes('IA') ? 'Blood Group A' : 'Blood Group B';
  }
  function aboCross(p1 = 'IAi', p2 = 'IBi') {
    const g1 = parseAbo(p1);
    const g2 = parseAbo(p2);
    const grid = [];
    const genotypeCounts = {};
    const phenotypeCounts = {};
    for (const a of g1) {
      const row = [];
      for (const b of g2) {
        const geno = [a, b].sort((x, y) => ABO_ORDER[x] - ABO_ORDER[y]).join('');
        const pheno = aboPhenotype(a, b);
        row.push({ genotype: geno, phenotype: pheno });
        genotypeCounts[geno] = (genotypeCounts[geno] || 0) + 1;
        phenotypeCounts[pheno] = (phenotypeCounts[pheno] || 0) + 1;
      }
      grid.push(row);
    }
    return {
      model: 'abo',
      parents: [p1, p2],
      gametes: [g1, g2],
      grid,
      totalCells: 4,
      genotypeCounts,
      phenotypeCounts,
      assumptions: ['Multiple alleles (IA, IB, i) at one autosomal locus: IA and IB are codominant; both are completely dominant over i.'],
    };
  }

  function xLinkedCross(mother = 'XHXh', father = 'XHY') {
    const validM = { XHXH: ['XH', 'XH'], XHXh: ['XH', 'Xh'], XhXh: ['Xh', 'Xh'] };
    const validF = { XHY: ['XH', 'Y'], XhY: ['Xh', 'Y'] };
    if (!validM[mother] || !validF[father]) throw new RangeError('Invalid X-linked parental genotype.');
    const g1 = validM[mother];
    const g2 = validF[father];
    const grid = [];
    const genotypeCounts = {};
    const phenotypeCounts = {};
    for (const m of g1) {
      const row = [];
      for (const f of g2) {
        const alleles = f === 'Y' ? [m, 'Y'] : [m, f].sort((a, b) => (a === 'XH' && b === 'Xh' ? -1 : b === 'XH' && a === 'Xh' ? 1 : 0));
        const geno = alleles.join('');
        let pheno;
        if (geno === 'XHXH') pheno = 'Unaffected female';
        else if (geno === 'XHXh') pheno = 'Carrier female (unaffected)';
        else if (geno === 'XhXh') pheno = 'Affected female';
        else if (geno === 'XHY') pheno = 'Unaffected male';
        else pheno = 'Affected male';
        row.push({ genotype: geno, phenotype: pheno });
        genotypeCounts[geno] = (genotypeCounts[geno] || 0) + 1;
        phenotypeCounts[pheno] = (phenotypeCounts[pheno] || 0) + 1;
      }
      grid.push(row);
    }
    return {
      model: 'x-linked',
      parents: [mother, father],
      gametes: [g1, g2],
      grid,
      totalCells: 4,
      genotypeCounts,
      phenotypeCounts,
      assumptions: ['X-linked recessive model (e.g. haemophilia / red-green colour blindness); Y chromosome carries no homologous allele.'],
    };
  }

  function simulateOffspring(countsMap, sampleSize = 20, seed = 2027) {
    const n = clamp(Math.floor(Number(sampleSize) || 20), 1, 50000);
    const entries = Object.entries(countsMap);
    const total = entries.reduce((s, [, c]) => s + c, 0);
    if (!total) throw new RangeError('Distribution cannot be empty.');
    const rng = createRng(seed);
    const observed = Object.fromEntries(entries.map(([k]) => [k, 0]));
    const cumulative = [];
    let acc = 0;
    for (const [label, count] of entries) {
      acc += count / total;
      cumulative.push([label, acc]);
    }
    for (let i = 0; i < n; i += 1) {
      const r = rng();
      const hit = cumulative.find(([, cutoff]) => r <= cutoff) || cumulative[cumulative.length - 1];
      observed[hit[0]] += 1;
    }
    let chiSquare = 0;
    const comparison = entries.map(([label, count]) => {
      const expectedProb = count / total;
      const expectedCount = expectedProb * n;
      const obsCount = observed[label];
      if (expectedCount > 0) chiSquare += Math.pow(obsCount - expectedCount, 2) / expectedCount;
      return {
        label,
        expectedFraction: `${count}/${total}`,
        expectedPct: round(expectedProb * 100, 1),
        expectedCount: round(expectedCount, 1),
        observedCount: obsCount,
        observedPct: round((obsCount / n) * 100, 1),
      };
    });
    return {
      sampleSize: n,
      seed: Number(seed) >>> 0,
      chiSquare: round(chiSquare, 3),
      comparison,
      note: n < 50
        ? 'Small samples frequently deviate noticeably from Punnett expectations due to random fertilization chance.'
        : 'Larger sample sizes converge closer to theoretical Mendelian ratios, though random fluctuation remains.',
    };
  }

  /* =========================================================================
   * LAB 03 — RECOMBINANT DNA & BIOTECHNOLOGY CENTRE (Units 07 & 10)
   * ========================================================================= */
  const RESTRICTION_ENZYMES = Object.freeze({
    EcoRI: { name: 'EcoRI', site: 'GAATTC', cutOffset: 1, endType: 'sticky', overhang: '5′-AATT' },
    BamHI: { name: 'BamHI', site: 'GGATCC', cutOffset: 1, endType: 'sticky', overhang: '5′-GATC' },
    HindIII: { name: 'HindIII', site: 'AAGCTT', cutOffset: 1, endType: 'sticky', overhang: '5′-AGCT' },
    EcoRV: { name: 'EcoRV', site: 'GATATC', cutOffset: 3, endType: 'blunt', overhang: 'Blunt' },
    SmaI: { name: 'SmaI', site: 'CCCGGG', cutOffset: 3, endType: 'blunt', overhang: 'Blunt' },
  });

  function gelMigrationDistance(lengthBp, maxBp = 10000, minBp = 10) {
    const safeBp = clamp(Number(lengthBp) || minBp, minBp, maxBp * 10);
    const logMin = Math.log10(minBp);
    const logMax = Math.log10(maxBp);
    const normalized = (logMax - Math.log10(safeBp)) / (logMax - logMin);
    return round(clamp(0.08 + normalized * 0.84, 0.05, 0.96), 4);
  }

  function restrictionDigest(rawSeq, enzymeNames = ['EcoRI'], { topology = 'linear' } = {}) {
    const parsed = cleanDna(rawSeq);
    if (!parsed.valid) return { valid: false, error: parsed.error };
    const seq = parsed.sequence;
    const chosen = (Array.isArray(enzymeNames) ? enzymeNames : [enzymeNames]).filter((n) => RESTRICTION_ENZYMES[n]);
    const cuts = [];
    const searchStr = topology === 'circular' ? seq + seq.slice(0, 6) : seq;
    for (const name of chosen) {
      const enzyme = RESTRICTION_ENZYMES[name];
      let from = 0;
      while (from < seq.length) {
        const hit = searchStr.indexOf(enzyme.site, from);
        if (hit < 0 || hit >= seq.length) break;
        const cutPos = (hit + enzyme.cutOffset) % seq.length;
        cuts.push({ enzyme: name, siteStart: hit, cutPos, endType: enzyme.endType, overhang: enzyme.overhang });
        from = hit + 1;
      }
    }
    const uniquePositions = [...new Set(cuts.map((c) => c.cutPos))].sort((a, b) => a - b);
    const fragments = [];
    if (!uniquePositions.length) {
      fragments.push({ start: 0, end: seq.length, lengthBp: seq.length, sequence: seq, migration: gelMigrationDistance(seq.length) });
    } else if (topology === 'circular') {
      for (let i = 0; i < uniquePositions.length; i += 1) {
        const start = uniquePositions[i];
        const next = uniquePositions[(i + 1) % uniquePositions.length];
        const lengthBp = next > start ? next - start : (seq.length - start) + next;
        const fragSeq = next > start ? seq.slice(start, next) : seq.slice(start) + seq.slice(0, next);
        fragments.push({ start, end: next, lengthBp, sequence: fragSeq, migration: gelMigrationDistance(lengthBp) });
      }
    } else {
      const points = [0, ...uniquePositions.filter((p) => p > 0 && p < seq.length), seq.length];
      for (let i = 0; i < points.length - 1; i += 1) {
        const start = points[i];
        const end = points[i + 1];
        const lengthBp = end - start;
        fragments.push({ start, end, lengthBp, sequence: seq.slice(start, end), migration: gelMigrationDistance(lengthBp) });
      }
    }
    const sortedBySizeDesc = fragments.slice().sort((a, b) => b.lengthBp - a.lengthBp);
    const endTypes = [...new Set(chosen.map((n) => `${RESTRICTION_ENZYMES[n].endType}:${RESTRICTION_ENZYMES[n].overhang}`))];
    const ligationCompatible = chosen.length === 1 || (chosen.length > 1 && chosen.every((n) => RESTRICTION_ENZYMES[n].endType === 'blunt'));
    return {
      valid: true,
      topology,
      totalLengthBp: seq.length,
      enzymes: chosen,
      cuts: cuts.sort((a, b) => a.cutPos - b.cutPos),
      fragments,
      gelBands: sortedBySizeDesc,
      fragmentSumBp: fragments.reduce((s, f) => s + f.lengthBp, 0),
      ligationCompatible,
      endCompatibilityNote: ligationCompatible
        ? 'Compatible ends: DNA ligase can seal phosphodiester bonds between matching ends.'
        : `Incompatible sticky overhangs (${endTypes.join(' vs ')}) prevent direct ligation without blunting or a shared enzyme.`,
      assumptions: ['Conceptual log-linear agarose gel migration (larger fragments migrate shorter distances toward the anode). Not an empirical wet-lab gel.'],
    };
  }

  function pcrSimulate(cycles = 10, { initialCopies = 1, efficiency = 1.0 } = {}) {
    const n = clamp(Math.floor(Number(cycles) || 1), 1, 35);
    const init = clamp(Math.floor(Number(initialCopies) || 1), 1, 1000);
    const eff = clamp(Number(efficiency) || 1, 0.5, 1.0);
    const series = [];
    for (let c = 1; c <= n; c += 1) {
      const idealTotal = init * Math.pow(2, c);
      const exactTargetIdeal = init * Math.max(0, Math.pow(2, c) - 2 * c);
      const effectiveTotal = Math.round(init * Math.pow(1 + eff, c));
      series.push({ cycle: c, idealTotal, exactTargetIdeal, effectiveTotal });
    }
    return {
      cycles: n,
      initialCopies: init,
      efficiency: eff,
      phases: [
        { step: 'Denaturation', tempC: 94, role: 'Breaks hydrogen bonds between complementary DNA strands to form single-stranded templates.' },
        { step: 'Annealing', tempC: 55, role: 'Forward and reverse primers bind complementary 3′ target borders on opposite strands.' },
        { step: 'Extension', tempC: 72, role: 'Thermostable Taq DNA polymerase synthesizes new strands 5′→3′ from primer 3′-OH ends.' },
      ],
      final: series[series.length - 1],
      series,
      assumptions: ['Ideal exponential amplification assumes unlimited dNTPs, primers and enzyme activity; real PCR plateaus in late cycles.'],
    };
  }

  /* =========================================================================
   * LAB 04 — CELL BIOLOGY, MEMBRANES, DIVISION & ENZYMES (Units 01 & 02)
   * ========================================================================= */
  function osmosisModel({ cellType = 'plant', cellSoluteKPa = -600, externalSoluteKPa = -200 } = {}) {
    const psiSCell = clamp(Number(cellSoluteKPa), -2000, 0);
    const psiSExt = clamp(Number(externalSoluteKPa), -2000, 0);
    const psiExt = psiSExt; // Open external solution: Psi_p = 0
    // Initial comparison at zero turgor (flaccid start) to determine equilibrium state
    let netDirection = 'equilibrium';
    let finalPressureKPa = 0;
    let finalCellPsiKPa = psiExt;
    let stateLabel = 'Isotonic / dynamic equilibrium';
    let explanation = 'External and intracellular water potentials match; water moves equally in both directions with zero net movement.';

    if (psiExt > psiSCell) {
      netDirection = 'into-cell';
      if (cellType === 'plant') {
        finalPressureKPa = round(psiExt - psiSCell, 1);
        finalCellPsiKPa = psiExt;
        stateLabel = 'Turgid plant cell';
        explanation = `External Ψ (${psiExt} kPa) is higher (less negative) than initial cell Ψs (${psiSCell} kPa). Water enters by osmosis until cell wall pressure potential rises to +${finalPressureKPa} kPa (Ψcell = Ψext).`;
      } else {
        finalPressureKPa = 0;
        finalCellPsiKPa = psiSCell;
        stateLabel = 'Haemolysis / cell lysis risk';
        explanation = `External Ψ (${psiExt} kPa) is higher than animal cell Ψ (${psiSCell} kPa). Without a rigid cellulose wall to generate Ψp, excess water influx causes swelling and bursting (lysis).`;
      }
    } else if (psiExt < psiSCell) {
      netDirection = 'out-of-cell';
      finalPressureKPa = 0;
      finalCellPsiKPa = psiExt;
      if (cellType === 'plant') {
        stateLabel = 'Plasmolysed plant cell';
        explanation = `External Ψ (${psiExt} kPa) is lower (more negative) than cell Ψ (${psiSCell} kPa). Net water exits by osmosis; Ψp drops to 0 kPa and the protoplast pulls away from the cell wall.`;
      } else {
        stateLabel = 'Crenated (shrunken) animal cell';
        explanation = `External Ψ (${psiExt} kPa) is lower than animal cell Ψ (${psiSCell} kPa). Net water leaves by osmosis, shrinking the cell (crenation).`;
      }
    } else if (cellType === 'plant') {
      stateLabel = 'Incipient plasmolysis (flaccid)';
      explanation = `External Ψ (${psiExt} kPa) equals cell Ψs (${psiSCell} kPa) with Ψp = 0 kPa: incipient plasmolysis.`;
    }
    return {
      cellType,
      cellSoluteKPa: psiSCell,
      externalSoluteKPa: psiSExt,
      finalPressureKPa,
      finalCellPsiKPa,
      netDirection,
      stateLabel,
      explanation,
      equation: `Ψ = Ψs + Ψp (${finalCellPsiKPa} = ${psiSCell} + ${finalPressureKPa} kPa at equilibrium for plant cell)`,
      assumptions: ['Simplified osmotic model ignoring solute permeability and small volume-dilution shifts of Ψs.'],
    };
  }

  const ENZYME_PROFILES = Object.freeze({
    pepsin: { name: 'Pepsin (gastric)', optTemp: 37, maxTemp: 58, optPh: 2.0, phSpread: 1.5, km: 2.5 },
    amylase: { name: 'Salivary amylase', optTemp: 37, maxTemp: 60, optPh: 6.8, phSpread: 1.8, km: 2.0 },
    trypsin: { name: 'Trypsin (intestinal)', optTemp: 37, maxTemp: 60, optPh: 8.2, phSpread: 1.6, km: 2.2 },
  });

  function enzymeKinetics({ enzyme = 'amylase', tempC = 37, pH = 7, substrateConc = 4, enzymeConc = 1, inhibitor = 'none' } = {}) {
    const profile = ENZYME_PROFILES[enzyme] || ENZYME_PROFILES.amylase;
    const T = clamp(Number(tempC), 0, 80);
    const phVal = clamp(Number(pH), 1, 13);
    const S = clamp(Number(substrateConc), 0, 20);
    const E = clamp(Number(enzymeConc), 0.2, 3);

    // Thermal factor: rising kinetic collisions up to optimum, steep denaturation above optimum
    let tempFactor;
    let tempState = 'Near optimal kinetic energy';
    if (T <= profile.optTemp) {
      tempFactor = Math.pow(2, (T - profile.optTemp) / 15);
      if (T < 15) tempState = 'Low kinetic energy (few effective enzyme-substrate collisions; NOT denatured)';
    } else if (T >= profile.maxTemp) {
      tempFactor = 0;
      tempState = 'Denatured: heat broke H-bonds/hydrophobic interactions maintaining active-site 3D shape';
    } else {
      const frac = (T - profile.optTemp) / (profile.maxTemp - profile.optTemp);
      tempFactor = Math.max(0, 1 - Math.pow(frac, 2.2));
      tempState = 'Partial thermal denaturation: active-site distortion outweighs faster collisions';
    }

    const phFactor = Math.exp(-0.5 * Math.pow((phVal - profile.optPh) / profile.phSpread, 2));
    const effectiveKm = inhibitor === 'competitive' ? profile.km * 3.0 : profile.km;
    const vmaxFactor = inhibitor === 'non-competitive' ? 0.45 : 1.0;
    const saturation = S === 0 ? 0 : S / (effectiveKm + S);
    const rate = round(100 * E * vmaxFactor * tempFactor * phFactor * saturation, 2);

    const curve = [];
    for (let s = 0; s <= 20; s += 2) {
      const sat = s === 0 ? 0 : s / (effectiveKm + s);
      curve.push({ substrate: s, rate: round(100 * E * vmaxFactor * tempFactor * phFactor * sat, 2) });
    }
    return {
      enzyme: profile.name,
      tempC: T,
      pH: phVal,
      substrateConc: S,
      enzymeConc: E,
      inhibitor,
      rate,
      tempFactor: round(tempFactor, 3),
      phFactor: round(phFactor, 3),
      saturationPct: round(saturation * 100, 1),
      tempState,
      curve,
      assumptions: ['Illustrative Michaelis-Menten + bell-curve pH + asymmetric thermal-denaturation model.'],
    };
  }

  const LENGTH_TO_UM = Object.freeze({ nm: 0.001, um: 1, mm: 1000, cm: 10000 });
  function magnificationCalc({ imageValue, imageUnit = 'mm', actualValue, actualUnit = 'um' }) {
    const img = Number(imageValue);
    const act = Number(actualValue);
    if (!Number.isFinite(img) || img <= 0 || !Number.isFinite(act) || act <= 0) {
      throw new RangeError('Image size and actual size must be positive numbers.');
    }
    if (!LENGTH_TO_UM[imageUnit] || !LENGTH_TO_UM[actualUnit]) throw new RangeError('Unsupported unit (use nm, um, mm, or cm).');
    const imageUm = img * LENGTH_TO_UM[imageUnit];
    const actualUm = act * LENGTH_TO_UM[actualUnit];
    return {
      imageUm: round(imageUm, 4),
      actualUm: round(actualUm, 4),
      magnification: round(imageUm / actualUm, 2),
      formula: `M = I / A = ${round(imageUm, 4)} µm / ${round(actualUm, 4)} µm = ×${round(imageUm / actualUm, 2)}`,
    };
  }

  function cellDivisionStages(diploid2n = 4, mode = 'mitosis') {
    const twoN = clamp(Math.floor(Number(diploid2n) / 2) * 2 || 4, 2, 46);
    const n = twoN / 2;
    if (mode === 'meiosis') {
      return [
        { stage: 'Interphase (G1)', chromosomesPerCell: twoN, chromatidsPerCell: twoN, ploidy: '2n', dnaRelative: '2C', detail: 'Unreplicated chromosomes; cell grows.' },
        { stage: 'Interphase (S -> G2)', chromosomesPerCell: twoN, chromatidsPerCell: twoN * 2, ploidy: '2n', dnaRelative: '4C', detail: 'DNA replicates; each chromosome now has 2 sister chromatids.' },
        { stage: 'Meiosis I — Prophase I & Metaphase I', chromosomesPerCell: twoN, chromatidsPerCell: twoN * 2, ploidy: '2n', dnaRelative: '4C', detail: 'Homologous pairs form bivalents; crossing over at chiasmata; independent assortment on equator.' },
        { stage: 'Meiosis I — Anaphase I', chromosomesPerCell: twoN, chromatidsPerCell: twoN * 2, ploidy: '2n (separating)', dnaRelative: '4C', detail: 'Homologous chromosomes separate to opposite poles; centromeres do NOT split.' },
        { stage: 'End of Meiosis I (2 daughter cells)', chromosomesPerCell: n, chromatidsPerCell: twoN, ploidy: 'n', dnaRelative: '2C', detail: 'Chromosome number halved (reduction division); each chromosome still has 2 chromatids.' },
        { stage: 'Meiosis II — Anaphase II', chromosomesPerCell: twoN, chromatidsPerCell: twoN, ploidy: 'n -> separating', dnaRelative: '2C', detail: 'Centromeres split; sister chromatids separate as independent chromosomes.' },
        { stage: 'End of Meiosis II (4 haploid gametes)', chromosomesPerCell: n, chromatidsPerCell: n, ploidy: 'n', dnaRelative: '1C', detail: 'Four genetically distinct haploid cells with single-chromatid chromosomes.' },
      ];
    }
    return [
      { stage: 'Interphase (G1)', chromosomesPerCell: twoN, chromatidsPerCell: twoN, ploidy: '2n', dnaRelative: '2C', detail: 'Unreplicated chromosomes; protein/organelle synthesis.' },
      { stage: 'Interphase (S -> G2)', chromosomesPerCell: twoN, chromatidsPerCell: twoN * 2, ploidy: '2n', dnaRelative: '4C', detail: 'Semiconservative DNA replication doubles chromatids while chromosome count (centromeres) stays 2n.' },
      { stage: 'Prophase & Metaphase', chromosomesPerCell: twoN, chromatidsPerCell: twoN * 2, ploidy: '2n', dnaRelative: '4C', detail: 'Chromosomes condense and align individually along the metaphase plate.' },
      { stage: 'Anaphase', chromosomesPerCell: twoN * 2, chromatidsPerCell: twoN * 2, ploidy: '2n (two poles)', dnaRelative: '4C', detail: 'Centromeres split; each former sister chromatid is now counted as an individual daughter chromosome.' },
      { stage: 'Telophase & Cytokinesis (2 daughter cells)', chromosomesPerCell: twoN, chromatidsPerCell: twoN, ploidy: '2n', dnaRelative: '2C', detail: 'Two genetically identical diploid daughter cells restored to 2n chromosomes.' },
    ];
  }

  /* =========================================================================
   * LAB 05 — PHOTOSYNTHESIS & CELLULAR RESPIRATION (Unit 02)
   * ========================================================================= */
  function photosynthesisRate({ lightIntensity = 60, co2Ppm = 400, tempC = 25, pathway = 'C3' } = {}) {
    const light = clamp(Number(lightIntensity), 0, 100);
    const co2 = clamp(Number(co2Ppm), 0, 1200);
    const T = clamp(Number(tempC), 5, 50);
    const isC4 = pathway === 'C4';

    const rLight = (light / (light + 18)) * 115;
    const co2Km = isC4 ? 90 : 280;
    const rCo2 = (co2 / (co2 + co2Km)) * (isC4 ? 120 : 105);
    const optT = isC4 ? 35 : 26;
    const maxT = isC4 ? 48 : 42;
    let rTemp;
    if (T <= optT) rTemp = Math.max(5, 100 * Math.pow(2, (T - optT) / 14));
    else if (T >= maxT) rTemp = 0;
    else rTemp = 100 * (1 - Math.pow((T - optT) / (maxT - optT), 2));

    const actual = round(Math.min(rLight, rCo2, rTemp), 2);
    let limitingFactor = 'Light intensity';
    if (rTemp <= rLight && rTemp <= rCo2) limitingFactor = T > optT ? 'High temperature (enzyme denaturation / photorespiration)' : 'Low temperature (enzyme kinetics)';
    else if (rCo2 <= rLight && rCo2 <= rTemp) limitingFactor = 'CO2 concentration';

    const curve = [];
    for (let l = 0; l <= 100; l += 10) {
      const rl = (l / (l + 18)) * 115;
      curve.push({ light: l, rate: round(Math.min(rl, rCo2, rTemp), 2) });
    }
    return {
      pathway: isC4 ? 'C4' : 'C3',
      lightIntensity: light,
      co2Ppm: co2,
      tempC: T,
      rate: actual,
      components: { lightCap: round(rLight, 1), co2Cap: round(rCo2, 1), tempCap: round(rTemp, 1) },
      limitingFactor,
      curve,
      assumptions: ['Blackman limiting-factor educational model. C4 PEP carboxylase concentrates CO2 in bundle-sheath cells, reducing photorespiration.'],
    };
  }

  function respirationLedger({ mode = 'aerobic', glucoseMoles = 1 } = {}) {
    const m = clamp(Number(glucoseMoles) || 1, 1, 10);
    if (mode === 'anaerobic-lactate') {
      return {
        mode,
        glucoseMoles: m,
        netEquation: `${m} C6H12O6 -> ${2 * m} C3H6O3 (lactate) + ${2 * m} net ATP`,
        carbonIn: 6 * m,
        carbonOut: 6 * m,
        co2Moles: 0,
        atpYield: 2 * m,
        stages: [
          { name: 'Glycolysis', location: 'Cytosol', inputs: `${m} glucose, ${2 * m} NAD+`, outputs: `${2 * m} pyruvate, ${2 * m} NADH, ${2 * m} net ATP` },
          { name: 'Lactic acid fermentation', location: 'Cytosol', inputs: `${2 * m} pyruvate, ${2 * m} NADH`, outputs: `${2 * m} lactate, ${2 * m} NAD+ regenerated (keeps glycolysis running)` },
        ],
        assumptions: ['No O2 required; NADH is re-oxidized to NAD+ without electron transport chain.'],
      };
    }
    if (mode === 'anaerobic-ethanol') {
      return {
        mode,
        glucoseMoles: m,
        netEquation: `${m} C6H12O6 -> ${2 * m} C2H5OH + ${2 * m} CO2 + ${2 * m} net ATP`,
        carbonIn: 6 * m,
        carbonOut: 6 * m,
        co2Moles: 2 * m,
        atpYield: 2 * m,
        stages: [
          { name: 'Glycolysis', location: 'Cytosol', inputs: `${m} glucose, ${2 * m} NAD+`, outputs: `${2 * m} pyruvate, ${2 * m} NADH, ${2 * m} net ATP` },
          { name: 'Alcoholic fermentation', location: 'Cytosol', inputs: `${2 * m} pyruvate, ${2 * m} NADH`, outputs: `${2 * m} ethanol, ${2 * m} CO2, ${2 * m} NAD+ regenerated` },
        ],
        assumptions: ['Occurs in yeast and some plant tissues under anoxia; decarboxylation releases CO2.'],
      };
    }
    return {
      mode: 'aerobic',
      glucoseMoles: m,
      netEquation: `${m} C6H12O6 + ${6 * m} O2 -> ${6 * m} CO2 + ${6 * m} H2O + ~${32 * m} ATP (NIE modern chemiosmotic estimate)`,
      carbonIn: 6 * m,
      carbonOut: 6 * m,
      co2Moles: 6 * m,
      atpYield: 32 * m,
      atpYieldClassicalNote: `Classical textbook maximum counts ${38 * m} ATP (3 ATP/NADH, 2 ATP/FADH2); modern chemiosmotic NIE accounting gives ~${30 * m}–${32 * m} ATP (2.5 ATP/NADH, 1.5 ATP/FADH2).`,
      stages: [
        { name: 'Glycolysis', location: 'Cytosol', inputs: `${m} glucose`, outputs: `${2 * m} pyruvate, ${2 * m} net ATP (substrate-level), ${2 * m} NADH` },
        { name: 'Pyruvate oxidation (Link)', location: 'Mitochondrial matrix', inputs: `${2 * m} pyruvate`, outputs: `${2 * m} acetyl-CoA, ${2 * m} CO2, ${2 * m} NADH` },
        { name: 'Krebs (Citric acid) cycle', location: 'Mitochondrial matrix', inputs: `${2 * m} acetyl-CoA`, outputs: `${4 * m} CO2, ${2 * m} ATP/GTP, ${6 * m} NADH, ${2 * m} FADH2` },
        { name: 'Oxidative phosphorylation', location: 'Inner mitochondrial membrane (cristae)', inputs: `${10 * m} NADH, ${2 * m} FADH2, ${6 * m} O2`, outputs: `~${28 * m} ATP (chemiosmosis), ${6 * m} H2O` },
      ],
      assumptions: ['Complete aerobic oxidation; actual ATP yield varies by shuttle mechanism (malate-aspartate vs glycerol-phosphate) and proton leak.'],
    };
  }

  /* =========================================================================
   * LAB 06 — PLANT FORM, FUNCTION & TRANSPIRATION (Unit 04)
   * ========================================================================= */
  function transpirationModel({ light = 70, wind = 35, humidity = 55, tempC = 28, soilWater = 80 } = {}) {
    const L = clamp(Number(light), 0, 100);
    const W = clamp(Number(wind), 0, 100);
    const H = clamp(Number(humidity), 10, 100);
    const T = clamp(Number(tempC), 10, 45);
    const SW = clamp(Number(soilWater), 0, 100);

    const stomatalAperture = round(clamp((0.08 + 0.92 * (L / (L + 20))) * (SW < 20 ? 0.15 : SW / (SW + 15)), 0.05, 1), 3);
    const vpdGradient = clamp((100 - H) / 100, 0.02, 0.95) * (0.55 + (T - 10) / 45);
    const boundaryLayerFactor = 0.65 + 0.75 * (W / (W + 30));
    const rateRelative = round(clamp(stomatalAperture * vpdGradient * boundaryLayerFactor * 100, 0.5, 100), 1);
    const potometerMmPerMin = round(rateRelative * 0.18, 2);
    const guardCellState = SW < 20
      ? 'Flaccid (ABA-triggered K+ efflux closes stomata under soil drought)'
      : L < 15
        ? 'Mostly closed in low light / darkness'
        : 'Turgid (K+ influx lowers guard-cell Ψs -> osmotic water entry opens pore)';
    return {
      inputs: { light: L, wind: W, humidity: H, tempC: T, soilWater: SW },
      stomatalAperturePct: round(stomatalAperture * 100, 1),
      rateRelative,
      potometerMmPerMin,
      guardCellState,
      xylemVsPhloem: {
        xylem: 'Unidirectional (roots -> leaves); dead lignified vessels/tracheids; passive cohesion-tension pull driven by transpiration.',
        phloem: 'Bidirectional (source -> sink); living sieve-tube elements + companion cells; active sucrose loading & Münch pressure-flow.',
      },
      assumptions: ['SIMULATED - NOT MEASURED. Note: a potometer directly measures water uptake (approx. 98-99% transpiration; ~1-2% used in photosynthesis/turgor).'],
    };
  }

  /* =========================================================================
   * LAB 07 — HUMAN CIRCULATION & RESPIRATORY PHYSIOLOGY (Unit 05)
   * ========================================================================= */
  const CARDIAC_PHASES = Object.freeze({
    'atrial-systole': {
      id: 'atrial-systole',
      label: 'Atrial Systole',
      fraction: 0.125,
      avValves: 'OPEN',
      semilunarValves: 'CLOSED',
      lvPressureMmHg: 12,
      aorticPressureMmHg: 82,
      flowDirection: 'Atria -> Ventricles (final 20-30% ventricular filling)',
      heartSound: 'Silent (follows P-wave atrial depolarization)',
    },
    'ventricular-systole': {
      id: 'ventricular-systole',
      label: 'Ventricular Systole',
      fraction: 0.375,
      avValves: 'CLOSED',
      semilunarValves: 'OPEN',
      lvPressureMmHg: 120,
      aorticPressureMmHg: 118,
      flowDirection: 'Ventricles -> Pulmonary artery & Aorta (ejection)',
      heartSound: 'First heart sound "LUB" (S1) when AV valves snap shut at onset',
    },
    'joint-diastole': {
      id: 'joint-diastole',
      label: 'Complete Cardiac Diastole',
      fraction: 0.5,
      avValves: 'OPEN',
      semilunarValves: 'CLOSED',
      lvPressureMmHg: 5,
      aorticPressureMmHg: 92,
      flowDirection: 'Venae cavae & Pulmonary veins -> Atria -> Ventricles (passive filling)',
      heartSound: 'Second heart sound "DUB" (S2) when semilunar valves snap shut at onset',
    },
  });

  const RBC_CIRCUIT = Object.freeze([
    { step: 1, location: 'Right Atrium', oxygenated: false, vesselKind: 'Chamber' },
    { step: 2, location: 'Right Ventricle (via Tricuspid valve)', oxygenated: false, vesselKind: 'Chamber' },
    { step: 3, location: 'Pulmonary Artery', oxygenated: false, vesselKind: 'Artery carrying DEOXYGENATED blood away from heart' },
    { step: 4, location: 'Alveolar Capillaries (O2 loads, CO2 unloads)', oxygenated: true, vesselKind: 'Gas exchange' },
    { step: 5, location: 'Pulmonary Vein', oxygenated: true, vesselKind: 'Vein carrying OXYGENATED blood to heart' },
    { step: 6, location: 'Left Atrium', oxygenated: true, vesselKind: 'Chamber' },
    { step: 7, location: 'Left Ventricle (via Bicuspid/Mitral valve)', oxygenated: true, vesselKind: 'Chamber' },
    { step: 8, location: 'Aorta', oxygenated: true, vesselKind: 'Systemic artery' },
    { step: 9, location: 'Systemic Tissue Capillaries (O2 unloads via Bohr effect)', oxygenated: false, vesselKind: 'Exchange' },
    { step: 10, location: 'Venae Cavae (Superior/Inferior)', oxygenated: false, vesselKind: 'Systemic vein returning to Right Atrium' },
  ]);

  function cardiacCycle({ phase = 'ventricular-systole', heartRateBpm = 75, strokeVolumeMl = 70 } = {}) {
    const hr = clamp(Number(heartRateBpm) || 75, 40, 200);
    const sv = clamp(Number(strokeVolumeMl) || 70, 40, 140);
    const spec = CARDIAC_PHASES[phase] || CARDIAC_PHASES['ventricular-systole'];
    const cycleSec = round(60 / hr, 3);
    const phaseSec = round(cycleSec * spec.fraction, 3);
    const cardiacOutputLMin = round((hr * sv) / 1000, 2);
    // Strict physiological invariant: AV and Semilunar valves are never simultaneously open in normal ejection/filling phases
    const valveInvariantOk = !(spec.avValves === 'OPEN' && spec.semilunarValves === 'OPEN');
    return {
      ...spec,
      heartRateBpm: hr,
      strokeVolumeMl: sv,
      cycleSec,
      phaseSec,
      cardiacOutputLMin,
      valveInvariantOk,
      rbcCircuit: RBC_CIRCUIT,
      assumptions: ['Illustrative resting adult human cardiac pressures and phase proportions; not a clinical ECG/hemodynamic diagnostic tool.'],
    };
  }

  function oxygenDissociationCurve({ pCO2KPa = 5.3 } = {}) {
    const co2 = clamp(Number(pCO2KPa) || 5.3, 3.0, 9.5);
    const p50 = 3.5 + (co2 - 5.3) * 0.45; // Bohr shift: higher pCO2 raises P50 -> right shift
    const hillN = 2.7;
    const points = [];
    for (let po2 = 0; po2 <= 14; po2 += 1) {
      const sat = po2 === 0 ? 0 : (Math.pow(po2, hillN) / (Math.pow(po2, hillN) + Math.pow(p50, hillN))) * 100;
      points.push({ pO2KPa: po2, saturationPct: round(sat, 1) });
    }
    const satAtTissue = points.find((p) => p.pO2KPa === 4).saturationPct;
    const satAtAlveoli = points.find((p) => p.pO2KPa === 13).saturationPct;
    return {
      pCO2KPa: co2,
      p50KPa: round(p50, 2),
      satAtAlveoliPct: satAtAlveoli,
      satAtTissuePct: satAtTissue,
      unloadedPct: round(satAtAlveoli - satAtTissue, 1),
      points,
      assumptions: ['Illustrative Hill-equation sigmoid (n=2.7) demonstrating cooperative O2 binding and the Bohr shift.'],
    };
  }

  /* =========================================================================
   * LAB 08 — NERVOUS, ENDOCRINE, RENAL & HOMEOSTASIS LAB (Unit 05)
   * ========================================================================= */
  const ACTION_POTENTIAL_STAGES = Object.freeze([
    { step: 1, name: 'Resting Potential', mv: -70, channels: 'Voltage-gated Na+ & K+ closed; K+ leak channels + Na+/K+ pump (3 Na+ out : 2 K+ in).', note: 'Inside of axon is negative relative to outside.' },
    { step: 2, name: 'Threshold Reached', mv: -55, channels: 'Local depolarization opens initial voltage-gated Na+ channels.', note: 'All-or-none law: sub-threshold stimuli fail to fire an action potential.' },
    { step: 3, name: 'Depolarization', mv: 30, channels: 'Voltage-gated Na+ channels open rapidly -> Na+ rushes IN.', note: 'Membrane potential reverses from -70 mV to roughly +30/+40 mV.' },
    { step: 4, name: 'Repolarization', mv: -40, channels: 'Na+ channels inactivate; voltage-gated K+ channels open -> K+ diffuses OUT.', note: 'Restores negative interior potential.' },
    { step: 5, name: 'Hyperpolarization (Undershoot)', mv: -80, channels: 'Slow-closing K+ channels briefly allow extra K+ efflux.', note: 'Enforces refractory period -> unidirectional impulse propagation.' },
    { step: 6, name: 'Return to Resting Potential', mv: -70, channels: 'Voltage-gated channels closed; Na+/K+ ATPase maintains concentration gradients.', note: 'Ready for next impulse.' },
  ]);

  function negativeFeedback({ system = 'thermoregulation', perturbation = 1.5 } = {}) {
    const delta = clamp(Number(perturbation) || 0, -5, 5);
    const sign = delta === 0 ? 0 : (delta > 0 ? 1 : -1);
    const responseSign = -sign;

    if (system === 'blood-glucose') {
      const baseline = 90; // mg/dL illustrative
      const currentVal = round(baseline + delta * 18, 1);
      if (sign > 0) {
        return {
          system, setPoint: '90 mg/dL (illustrative)', currentValue: `${currentVal} mg/dL`, perturbation: delta, responseSign,
          stimulus: 'Blood glucose rises above set point (e.g. after a carbohydrate meal).',
          receptor: 'Beta cells of Islets of Langerhans (pancreas)',
          coordinatingCenter: 'Pancreatic islets secrete INSULIN into blood',
          effectors: ['Liver & skeletal muscle cells increase glucose uptake and glycogenesis (glucose -> glycogen)', 'Body cells increase cellular respiration of glucose'],
          correctiveResponse: 'Blood glucose falls back toward normal set point.',
          assumptions: ['Educational non-diagnostic negative-feedback representation.'],
        };
      }
      if (sign < 0) {
        return {
          system, setPoint: '90 mg/dL (illustrative)', currentValue: `${currentVal} mg/dL`, perturbation: delta, responseSign,
          stimulus: 'Blood glucose falls below set point (e.g. fasting / exercise).',
          receptor: 'Alpha cells of Islets of Langerhans (pancreas)',
          coordinatingCenter: 'Pancreatic islets secrete GLUCAGON into blood',
          effectors: ['Liver cells accelerate glycogenolysis (glycogen -> glucose) and gluconeogenesis', 'Glucose released into hepatic vein'],
          correctiveResponse: 'Blood glucose rises back toward normal set point.',
          assumptions: ['Educational non-diagnostic negative-feedback representation.'],
        };
      }
      return {
        system, setPoint: '90 mg/dL (illustrative)', currentValue: `${baseline} mg/dL`, perturbation: 0, responseSign: 0,
        stimulus: 'Blood glucose at set point.', receptor: 'Pancreatic islets', coordinatingCenter: 'Basal insulin/glucagon balance',
        effectors: ['No corrective shift needed'], correctiveResponse: 'Homeostatic equilibrium maintained.',
        assumptions: ['Educational non-diagnostic negative-feedback representation.'],
      };
    }

    if (system === 'osmoregulation') {
      const baseline = 290; // mOsm/kg illustrative
      const currentVal = round(baseline + delta * 6, 1);
      if (sign > 0) {
        return {
          system, setPoint: '290 mOsm/kg (illustrative)', currentValue: `${currentVal} mOsm/kg (hypertonic / dehydrated)`, perturbation: delta, responseSign,
          stimulus: 'Blood osmolarity rises (low blood water potential due to sweating / low intake).',
          receptor: 'Osmoreceptors in the hypothalamus',
          coordinatingCenter: 'Hypothalamus signals posterior pituitary to release MORE ADH',
          effectors: ['Collecting ducts & distal convoluted tubules insert aquaporins -> higher water permeability', 'More water reabsorbed into blood -> small volume of concentrated urine; thirst triggered'],
          correctiveResponse: 'Blood water potential rises (osmolarity falls) back toward set point.',
          assumptions: ['Educational non-diagnostic nephron/ADH feedback representation.'],
        };
      }
      if (sign < 0) {
        return {
          system, setPoint: '290 mOsm/kg (illustrative)', currentValue: `${currentVal} mOsm/kg (hypotonic / excess water)`, perturbation: delta, responseSign,
          stimulus: 'Blood osmolarity falls (high blood water potential after drinking excess water).',
          receptor: 'Osmoreceptors in the hypothalamus',
          coordinatingCenter: 'Posterior pituitary reduces ADH secretion',
          effectors: ['Collecting duct walls become less permeable to water', 'Less water reabsorbed -> large volume of dilute urine excreted'],
          correctiveResponse: 'Blood osmolarity rises back toward set point.',
          assumptions: ['Educational non-diagnostic nephron/ADH feedback representation.'],
        };
      }
      return {
        system, setPoint: '290 mOsm/kg (illustrative)', currentValue: `${baseline} mOsm/kg`, perturbation: 0, responseSign: 0,
        stimulus: 'Plasma osmolarity at set point.', receptor: 'Hypothalamic osmoreceptors', coordinatingCenter: 'Basal ADH tone',
        effectors: ['Steady nephron reabsorption'], correctiveResponse: 'Water balance maintained.',
        assumptions: ['Educational non-diagnostic nephron/ADH feedback representation.'],
      };
    }

    // Default: thermoregulation
    const baseline = 37.0;
    const currentVal = round(baseline + delta * 0.4, 2);
    if (sign > 0) {
      return {
        system: 'thermoregulation', setPoint: '37.0 °C (illustrative)', currentValue: `${currentVal} °C`, perturbation: delta, responseSign,
        stimulus: 'Core body temperature rises above 37.0 °C.',
        receptor: 'Thermoreceptors in hypothalamus & skin',
        coordinatingCenter: 'Thermoregulatory centre in hypothalamus activates heat-loss centre',
        effectors: ['Cutaneous arterioles undergo vasodilation (more blood near skin surface -> radiation)', 'Sweat glands secrete sweat (evaporative cooling)', 'Hair erector muscles relax'],
        correctiveResponse: 'Heat loss increases and core temperature drops back toward 37.0 °C.',
        assumptions: ['Educational negative-feedback model; not a clinical fever/hyperthermia protocol.'],
      };
    }
    if (sign < 0) {
      return {
        system: 'thermoregulation', setPoint: '37.0 °C (illustrative)', currentValue: `${currentVal} °C`, perturbation: delta, responseSign,
        stimulus: 'Core body temperature falls below 37.0 °C.',
        receptor: 'Thermoreceptors in hypothalamus & skin',
        coordinatingCenter: 'Thermoregulatory centre in hypothalamus activates heat-conservation/production centre',
        effectors: ['Cutaneous arterioles undergo vasoconstriction (reduces skin blood flow)', 'Skeletal muscles shiver (metabolic heat)', 'Hair erector muscles contract; sweating stops'],
        correctiveResponse: 'Heat loss decreases & heat generation increases, raising core temperature back toward 37.0 °C.',
        assumptions: ['Educational negative-feedback model.'],
      };
    }
    return {
      system: 'thermoregulation', setPoint: '37.0 °C (illustrative)', currentValue: '37.0 °C', perturbation: 0, responseSign: 0,
      stimulus: 'Core temperature at set point.', receptor: 'Hypothalamic thermoreceptors', coordinatingCenter: 'Thermoneutral zone',
      effectors: ['Basal skin blood flow'], correctiveResponse: 'Thermal balance maintained.',
      assumptions: ['Educational negative-feedback model.'],
    };
  }

  /* =========================================================================
   * LAB 09 — EVOLUTION, BIODIVERSITY & SRI LANKAN ECOLOGY (Units 03 & 08)
   * ========================================================================= */
  const SRI_LANKA_ECOSYSTEMS = Object.freeze([
    {
      id: 'lowland-rainforest', name: 'Tropical Wet Lowland Rainforest (e.g. Sinharaja)',
      conditions: 'Annual rainfall > 2,000 mm, no dry season, ~27 °C, distinct canopy strata & buttress roots.',
      organisms: 'Dipterocarpus spp. (Hora), Mesua ferrea (Na), Purple-faced langur, Sri Lanka blue magpie.',
      pressures: 'Illegal logging, habitat fragmentation, invasive alien species.',
      conservation: 'UNESCO World Heritage Site; protected under Sri Lanka Fauna and Flora Protection Ordinance (FFPO).',
    },
    {
      id: 'dry-monsoon', name: 'Tropical Dry Mixed Evergreen Forest (Dry Zone)',
      conditions: 'Annual rainfall 1,000–1,500 mm (NE monsoon), pronounced dry period, drought-adapted canopy.',
      organisms: 'Chloroxylon swietenia (Satinwood), Manilkara hexandra (Palu), Asian elephant, Spotted deer, Leopard.',
      pressures: 'Human-elephant conflict, chena cultivation, unplanned clearing.',
      conservation: 'National park network (Yala, Wilpattu, Wasgamuwa) & wildlife corridors.',
    },
    {
      id: 'montane', name: 'Tropical Montane Cloud Forest (e.g. Horton Plains)',
      conditions: 'Elevation > 1,500 m, cool (~15 °C), persistent mist, gnarled stunted trees with epiphytic mosses/lichens.',
      organisms: 'Calophyllum walkeri (Keena), Rhododendron arboreum, Sambar deer, Rhino-horned lizard.',
      pressures: 'Climate warming, forest dieback, invasive Ulex europaeus (gorse).',
      conservation: 'Strict watershed protection (headwaters of Mahaweli, Kelani, Walawe rivers).',
    },
    {
      id: 'mangrove', name: 'Mangrove Ecosystem (Lagoons & Estuaries)',
      conditions: 'Brackish water, anaerobic muddy substrate, tidal fluctuation; prop/stilt roots, pneumatophores & vivipary.',
      organisms: 'Rhizophora spp., Avicennia spp., mud crabs, juvenile marine fish & prawns.',
      pressures: 'Shrimp aquaculture expansion, coastal filling, waste dumping.',
      conservation: 'Coastal buffer against erosion/tsunamis; nursery ground for fisheries; Ramsar conservation.',
    },
    {
      id: 'coral-reef', name: 'Coral Reefs (e.g. Hikkaduwa, Bar Reef, Pigeon Island)',
      conditions: 'Warm, shallow, clear sunlit marine water; mutualism between coral polyps and zooxanthellae.',
      organisms: 'Stony corals (Acropora), parrotfish, sea anemones, reef sharks.',
      pressures: 'Ocean warming (bleaching), destructive fishing, sediment runoff, anchor damage.',
      conservation: 'Marine National Parks & international CITES/CBD commitments.',
    },
  ]);

  function trophicEnergyFlow({ producerEnergyKJ = 10000, efficiencyPct = 10, levels = 4 } = {}) {
    const startE = clamp(Number(producerEnergyKJ) || 10000, 100, 1e8);
    const eff = clamp(Number(efficiencyPct) || 10, 1, 30);
    const count = clamp(Math.floor(Number(levels) || 4), 2, 5);
    const names = ['Producers (Autotrophs)', 'Primary Consumers (Herbivores)', 'Secondary Consumers', 'Tertiary Consumers', 'Quaternary Consumers'];
    const trophicLevels = [];
    for (let i = 0; i < count; i += 1) {
      const energyKJ = round(startE * Math.pow(eff / 100, i), 2);
      const lostToRespirationHeatKJ = i < count - 1 ? round(energyKJ * (1 - eff / 100), 2) : null;
      trophicLevels.push({
        level: i + 1,
        name: names[i],
        energyKJ,
        percentOfProducer: round((energyKJ / startE) * 100, 4),
        lostToNextLevelKJ: lostToRespirationHeatKJ,
        arrowNote: i === 0 ? 'Captures solar energy via photosynthesis' : `Receives ${eff}% of Level ${i} energy (arrows point from eaten -> consumer)`,
      });
    }
    return {
      producerEnergyKJ: startE,
      efficiencyPct: eff,
      trophicLevels,
      assumptions: ['Conceptual uniform trophic-efficiency pyramid (typically ~10%). Energy pyramids are always upright because energy is dissipated as respiratory heat at every step.'],
    };
  }

  function naturalSelectionSim({ initialP = 0.5, fitnessAA = 1.0, fitnessAa = 1.0, fitnessaa = 0.6, generations = 20 } = {}) {
    let p = clamp(Number(initialP), 0.001, 0.999);
    const wAA = clamp(Number(fitnessAA), 0, 1);
    const wAa = clamp(Number(fitnessAa), 0, 1);
    const waa = clamp(Number(fitnessaa), 0, 1);
    const gens = clamp(Math.floor(Number(generations) || 20), 1, 100);
    const history = [];
    for (let g = 0; g <= gens; g += 1) {
      const q = 1 - p;
      history.push({
        generation: g,
        p: round(p, 4),
        q: round(q, 4),
        freqAA: round(p * p, 4),
        freqAa: round(2 * p * q, 4),
        freqaa: round(q * q, 4),
      });
      const meanW = p * p * wAA + 2 * p * q * wAa + q * q * waa;
      if (meanW <= 0) break;
      p = clamp((p * p * wAA + p * q * wAa) / meanW, 0, 1);
    }
    const isHardyWeinberg = wAA === wAa && wAa === waa && wAA > 0;
    return {
      initialP: history[0].p,
      finalP: history[history.length - 1].p,
      finalQ: history[history.length - 1].q,
      isHardyWeinberg,
      history,
      assumptions: ['Deterministic infinite-population diploid selection model (no drift, mutation, or migration). Does not forecast real wild populations.'],
    };
  }

  /* =========================================================================
   * LAB 10 — MICROBIOLOGY & APPLIED BIOLOGY CENTRE (Units 09 & 10)
   * ========================================================================= */
  function microbialGrowthSim({ tempC = 35, pH = 7.0, nutrients = 80, intervention = 'none', hours = 24 } = {}) {
    const T = clamp(Number(tempC), 0, 125);
    const phVal = clamp(Number(pH), 2, 11);
    const N = clamp(Number(nutrients), 10, 100);
    const H = clamp(Math.floor(Number(hours) || 24), 6, 48);

    // Effective conditions adjusted by control intervention
    let effectiveT = T;
    let interventionEffect = 'No external control intervention; mesophilic batch culture model.';
    let killRate = 0;
    if (intervention === 'refrigeration') {
      effectiveT = 4;
      interventionEffect = 'Refrigeration (4 °C): bacteriostatic — slows enzyme activity and extends lag/generation time without killing all cells.';
    } else if (intervention === 'pasteurization') {
      effectiveT = 72;
      killRate = 0.28;
      interventionEffect = 'Pasteurization (~72 °C short hold): sharply reduces vegetative pathogens & spoilage microbes; heat-resistant endospores may survive.';
    } else if (intervention === 'autoclave') {
      effectiveT = 121;
      killRate = 0.85;
      interventionEffect = 'Autoclaving (121 °C, 15 psi moist heat, 15–20 min): true sterilization destroying both vegetative cells and bacterial endospores.';
    } else if (intervention === 'antiseptic') {
      killRate = 0.22;
      interventionEffect = 'Antiseptic/Disinfectant exposure: disrupts cell membranes/proteins, halting exponential growth and reducing viable count.';
    }

    const tempSuitability = effectiveT < 4 || effectiveT > 55 ? 0 : Math.exp(-0.5 * Math.pow((effectiveT - 35) / 11, 2));
    const phSuitability = Math.exp(-0.5 * Math.pow((phVal - 7.0) / 1.8, 2));
    const growthRateLogPerHr = killRate > 0 ? 0 : round(0.55 * tempSuitability * phSuitability, 3);
    const carryingCapacityLog = round(5.5 + (N / 100) * 3.8, 2); // ~5.9 to 9.3 log10 CFU/mL
    const lagHours = growthRateLogPerHr <= 0.05 ? H : Math.max(1, Math.round(2.5 / Math.max(0.2, tempSuitability * phSuitability)));
    const generationTimeMin = growthRateLogPerHr > 0.01 ? round((Math.log10(2) / growthRateLogPerHr) * 60, 1) : null;

    const points = [];
    let logCount = 3.0; // Start 10^3 CFU/mL
    let peakReachedAt = null;
    for (let hr = 0; hr <= H; hr += 1) {
      let phase = 'Lag';
      if (killRate > 0 && hr >= 1) {
        logCount = Math.max(0, logCount - killRate);
        phase = 'Death / Reduction';
      } else if (hr < lagHours) {
        phase = 'Lag';
      } else if (peakReachedAt === null && logCount < carryingCapacityLog - 0.1) {
        const logistic = growthRateLogPerHr * Math.max(0.05, 1 - (logCount - 3) / Math.max(1, carryingCapacityLog - 3));
        logCount = Math.min(carryingCapacityLog, logCount + Math.max(0.08, logistic));
        phase = 'Log (Exponential)';
        if (logCount >= carryingCapacityLog - 0.1) peakReachedAt = hr;
      } else if (peakReachedAt !== null && hr < peakReachedAt + Math.max(3, Math.round(N / 20))) {
        phase = 'Stationary';
      } else if (peakReachedAt !== null) {
        logCount = Math.max(1.5, logCount - 0.16);
        phase = 'Death';
      }
      points.push({ hour: hr, logCfu: round(logCount, 2), phase });
    }
    return {
      inputs: { tempC: T, effectiveTempC: effectiveT, pH: phVal, nutrients: N, intervention, hours: H },
      generationTimeMin,
      carryingCapacityLog,
      interventionEffect,
      points,
      assumptions: ['SIMULATED - NOT MEASURED. Conceptual closed batch-culture model for mesophilic bacteria. Virtual learning only — never culture unknown organisms at home.'],
    };
  }

  /* =========================================================================
   * UNIT 05 EXPANSION A — MENSTRUAL CYCLE HORMONAL FEEDBACK (Human Reproduction)
   * ========================================================================= */
  function menstrualCycleModel({ day = 14, fertilized = false } = {}) {
    const d = clamp(Math.round(Number(day) || 14), 1, 28);
    const fert = Boolean(fertilized);
    const gauss = (x, mu, sigma, amp) => amp * Math.exp(-0.5 * Math.pow((x - mu) / sigma, 2));

    function pointAt(t) {
      const fsh = round(
        16 + gauss(t, 4.5, 2.5, 24) + gauss(t, 13.5, 1.1, 36) - (t >= 16 ? 8 : 0),
        1
      );
      const lh = round(
        11 + gauss(t, 13.5, 0.85, 87) + (t >= 16 ? -2 : 0),
        1
      );
      let oestrogen = 14 + gauss(t, 12.2, 2.2, 78) + gauss(t, 21.5, 3.0, 46);
      let progesterone = 5 + gauss(t, 21.5, 3.2, 89);
      let endometriumMm;
      if (t <= 5) {
        endometriumMm = round(9.0 - ((t - 1) / 4) * 6.8, 1);
      } else if (t <= 14) {
        endometriumMm = round(2.2 + ((t - 5) / 9) * 6.3, 1);
      } else if (t <= 25) {
        endometriumMm = round(8.5 + ((t - 14) / 11) * 4.0, 1);
      } else {
        endometriumMm = fert ? 12.6 : round(12.5 - ((t - 25) / 3) * 3.2, 1);
      }
      if (fert && t >= 22) {
        progesterone = Math.max(progesterone, 88 + (t - 22) * 0.8);
        oestrogen = Math.max(oestrogen, 66 + (t - 22) * 0.9);
      }
      let phase = 'Proliferative / Follicular phase';
      if (t <= 5) phase = 'Menstrual phase';
      else if (t === 14) phase = 'Ovulation (Day 14)';
      else if (t >= 15 && t <= 28) phase = fert && t >= 22 ? 'Luteal / Implantation Rescue (hCG)' : 'Secretory / Luteal phase';

      return {
        day: t,
        fsh: clamp(round(fsh, 1), 4, 100),
        lh: clamp(round(lh, 1), 4, 100),
        oestrogen: clamp(round(oestrogen, 1), 5, 100),
        progesterone: clamp(round(progesterone, 1), 3, 100),
        endometriumMm,
        phase,
      };
    }

    const series = [];
    for (let t = 1; t <= 28; t += 1) series.push(pointAt(t));
    const current = series[d - 1];

    let feedbackMode = 'negative-feedback-follicular';
    let feedbackExplanation = 'Low-to-moderate oestrogen from growing follicles exerts negative feedback on anterior pituitary FSH/LH.';
    if (d <= 5) {
      feedbackMode = 'menstrual-withdrawal';
      feedbackExplanation = 'Low progesterone & oestrogen remove negative feedback; spiral arterioles constrict and functional endometrium sheds while FSH rises to recruit new follicles.';
    } else if (d >= 12 && d <= 14) {
      feedbackMode = 'positive-feedback-switch';
      feedbackExplanation = 'High sustained oestrogen from the mature Graafian follicle switches pituitary control from negative to POSITIVE feedback, triggering the Day 13-14 LH surge that induces ovulation.';
    } else if (fert && d >= 22) {
      feedbackMode = 'corpus-luteum-rescue';
      feedbackExplanation = 'Implanting blastocyst trophoblast secretes hCG, rescuing the corpus luteum so progesterone stays high, maintaining the secretory endometrium and suppressing FSH/LH.';
    } else if (d >= 15 && d <= 26) {
      feedbackMode = 'negative-feedback-luteal';
      feedbackExplanation = 'Corpus luteum secretes high progesterone + moderate oestrogen, maintaining vascularized secretory endometrium and exerting strong negative feedback inhibiting FSH and LH.';
    } else {
      feedbackMode = 'corpus-luteum-regression';
      feedbackExplanation = 'Without fertilization/hCG, the corpus luteum degenerates into corpus albicans; falling progesterone and oestrogen prepare the endometrium to shed on Day 1.';
    }

    return {
      day: d,
      fertilized: fert,
      current,
      series,
      ovulationDay: 14,
      lhSurgePeakDay: 13,
      progesteronePeakDay: 22,
      feedbackMode,
      feedbackExplanation,
      assumptions: ['SIMULATED - NOT MEASURED. Normalized 28-day NIE 2017 textbook hormonal cycle (0-100 relative hormone scale; real human cycle lengths and hormone levels vary widely).'],
    };
  }

  /* =========================================================================
   * UNIT 05 EXPANSION B — SLIDING FILAMENT SARCOMERE (Support & Movement)
   * ========================================================================= */
  function sarcomereModel({ contractionPct = 40, ca2Present = true, atpPresent = true } = {}) {
    const requestedPct = clamp(Math.round(Number(contractionPct) || 0), 0, 100);
    const hasCa = Boolean(ca2Present);
    const hasAtp = Boolean(atpPresent);
    const A_BAND_UM = 1.60; // Invariant thick myosin filament length

    let effectivePct = requestedPct;
    let stateCode = 'active-sliding';
    let stateLabel = 'Active cross-bridge cycling (Ca2+ exposes actin binding sites; ATP powers detachment & cocking)';
    if (!hasCa && hasAtp) {
      effectivePct = 0;
      stateCode = 'relaxed';
      stateLabel = 'Relaxed: Ca2+ is actively pumped back into sarcoplasmic reticulum; tropomyosin covers actin binding sites.';
    } else if (hasCa && !hasAtp) {
      effectivePct = Math.max(55, requestedPct);
      stateCode = 'rigor-mortis';
      stateLabel = 'Rigor state (ATP depleted): myosin heads remain tightly locked onto actin because ATP is required for cross-bridge detachment.';
    } else if (!hasCa && !hasAtp) {
      effectivePct = 0;
      stateCode = 'atp-starved-relaxed';
      stateLabel = 'No Ca2+ binding and no ATP: cross-bridges cannot cycle (note: active Ca2+ sequestration back into SR also requires ATP).';
    }

    const sarcomereLengthUm = round(2.60 - (effectivePct / 100) * 0.95, 2);
    const iBandTotalUm = round(Math.max(0.05, sarcomereLengthUm - A_BAND_UM), 2);
    const iBandHalfUm = round(iBandTotalUm / 2, 2);
    const hZoneUm = round(Math.max(0, 0.70 * (1 - effectivePct / 95)), 2);
    const overlapEachSideUm = round((A_BAND_UM - hZoneUm) / 2, 2);

    return {
      inputs: { contractionPct: requestedPct, ca2Present: hasCa, atpPresent: hasAtp },
      effectivePct,
      stateCode,
      stateLabel,
      sarcomereLengthUm,
      aBandUm: A_BAND_UM,
      iBandTotalUm,
      iBandHalfUm,
      hZoneUm,
      overlapEachSideUm,
      invariants: {
        aBandConstant: true,
        filamentsShorten: false,
        iBandShortens: effectivePct > 0,
        hZoneNarrows: effectivePct > 0,
        zLinesCloser: effectivePct > 0,
      },
      assumptions: ['SIMULATED - NOT MEASURED. Idealized skeletal sarcomere geometry (resting 2.60 um, constant myosin A-band 1.60 um). Filaments slide without changing individual filament lengths.'],
    };
  }

  /* =========================================================================
   * UNIT 05 EXPANSION C — ADAPTIVE IMMUNITY KINETICS (Immunity & Defence)
   * ========================================================================= */
  const IMMUNITY_MATRIX = Object.freeze([
    { type: 'Natural Active', antigenExposure: 'Yes (infection)', memoryCells: true, duration: 'Long-term / lifelong', example: 'Recovery from natural chickenpox or measles infection' },
    { type: 'Artificial Active', antigenExposure: 'Yes (vaccine antigen)', memoryCells: true, duration: 'Long-term (with boosters)', example: 'BCG, Hepatitis B, or tetanus toxoid vaccination' },
    { type: 'Natural Passive', antigenExposure: 'No (preformed antibodies)', memoryCells: false, duration: 'Short-term (weeks-months)', example: 'Maternal IgG across placenta; IgA in colostrum/breast milk' },
    { type: 'Artificial Passive', antigenExposure: 'No (injected antiserum)', memoryCells: false, duration: 'Immediate but short-term', example: 'Anti-venom serum (snakebite) or tetanus immunoglobulin (TIG)' },
  ]);

  function immuneResponseModel({ secondExposureDay = 28, includeAntigenB = true, vaccinated = false } = {}) {
    const day2 = clamp(Math.round(Number(secondExposureDay) || 28), 18, 40);
    const showB = Boolean(includeAntigenB);
    const vac = Boolean(vaccinated);

    function primaryCurve(dt) {
      if (dt < 0) return 0.05;
      if (dt < 5) return round(0.05 + dt * 0.02, 2); // 5-day lag phase
      const peak = 1.85;
      const rise = peak * (1 - Math.exp(-(dt - 5) / 3.2));
      const decay = dt > 14 ? Math.exp(-(dt - 14) / 14) : 1;
      return round(clamp(0.15 + rise * decay, 0.15, 2.0), 2);
    }

    function secondaryCurve(dt) {
      if (dt < 0) return 0;
      if (dt < 1) return 0.1; // Very short 1-2 day lag phase
      const peak = 3.75;
      const rise = peak * (1 - Math.exp(-(dt - 1) / 1.8));
      const decay = dt > 12 ? Math.exp(-(dt - 12) / 55) : 1; // Long persistence
      return round(clamp(rise * decay, 0, 3.85), 2);
    }

    const series = [];
    for (let day = 0; day <= 56; day += 1) {
      const primaryA = primaryCurve(day);
      const secondaryA = day >= day2 ? secondaryCurve(day - day2) : 0;
      const antiA = round(Math.max(primaryA, secondaryA), 2);
      const antiB = showB && day >= day2 ? primaryCurve(day - day2) : 0.05;
      series.push({ day, antiA, antiB });
    }

    const primaryPeakA = Math.max(...series.filter((p) => p.day < day2).map((p) => p.antiA));
    const secondaryPeakA = Math.max(...series.filter((p) => p.day >= day2).map((p) => p.antiA));
    const peakB = showB ? Math.max(...series.filter((p) => p.day >= day2).map((p) => p.antiB)) : 0;

    return {
      inputs: { secondExposureDay: day2, includeAntigenB: showB, vaccinated: vac },
      series,
      primaryLagDays: 5,
      secondaryLagDays: 1,
      primaryPeakLogA: primaryPeakA,
      secondaryPeakLogA: secondaryPeakA,
      primaryPeakLogB: peakB,
      dominantIsotypes: { primary: 'IgM rises first, followed by modest IgG', secondary: 'Rapid, high-affinity IgG surge from memory B lymphocytes' },
      specificityVerified: showB ? secondaryPeakA > peakB + 1.2 : true,
      vaccineNote: vac
        ? `Day 0 vaccine priming creates memory B & T cells without disease pathology; real pathogen exposure on Day ${day2} immediately triggers the protective secondary IgG surge.`
        : `Day 0 primary infection (Antigen A) leaves memory B cells; re-exposure on Day ${day2} produces a faster (~1-2 d lag), ~100x stronger secondary response while novel Antigen B still shows a slow primary curve (clonal specificity).`,
      matrix: IMMUNITY_MATRIX,
      assumptions: ['SIMULATED - NOT MEASURED. Conceptual log10 serum antibody titre model illustrating primary vs secondary humoral kinetics and clonal specificity.'],
    };
  }

  /* =========================================================================
   * UNIT 05 EXPANSION D — HUMAN GI TRACT DIGESTION & pH MAP (Human Nutrition)
   * ========================================================================= */
  const GI_STAGES = Object.freeze([
    {
      id: 'mouth',
      name: 'Mouth (Buccal Cavity)',
      pH: 6.8,
      secretions: 'Saliva (salivary glands: water, mucus, salivary amylase, lysozyme)',
      mechanical: 'Mastication (teeth increase surface area) + bolus formation by tongue',
      reactions: [
        { nutrient: 'starch', substrate: 'Starch (polysaccharide)', enzyme: 'Salivary amylase', product: 'Maltose + dextrins', physicalOnly: false },
      ],
      absorptionNote: 'Negligible nutrient absorption; swallowing moves bolus via oesophagus peristalsis.',
    },
    {
      id: 'stomach',
      name: 'Stomach',
      pH: 1.8,
      secretions: 'Gastric juice: HCl (parietal cells), pepsinogen -> pepsin (chief cells), mucus (goblet/mucous cells)',
      mechanical: 'Muscular churning produces acidic chyme; HCl kills most ingested microbes & denatures proteins (also stops salivary amylase)',
      reactions: [
        { nutrient: 'protein', substrate: 'Proteins', enzyme: 'Pepsin (activated from pepsinogen by HCl)', product: 'Polypeptides / shorter peptides', physicalOnly: false },
      ],
      absorptionNote: 'Minimal absorption (some water, alcohol, certain lipid-soluble drugs).',
    },
    {
      id: 'duodenum',
      name: 'Duodenum (Upper Small Intestine)',
      pH: 8.0,
      secretions: 'Bile (liver -> gall bladder; alkaline HCO3- & bile salts — NO digestive enzymes!) + Pancreatic juice (amylase, trypsinogen -> trypsin, chymotrypsin, pancreatic lipase, nucleases)',
      mechanical: 'Bile salts physically emulsify large lipid globules into tiny droplets, dramatically increasing surface area for lipase',
      reactions: [
        { nutrient: 'lipid', substrate: 'Large lipid globules', enzyme: 'Bile salts (PHYSICAL EMULSIFICATION — NOT AN ENZYME)', product: 'Emulsified lipid droplets', physicalOnly: true },
        { nutrient: 'starch', substrate: 'Remaining starch', enzyme: 'Pancreatic amylase', product: 'Maltose', physicalOnly: false },
        { nutrient: 'protein', substrate: 'Polypeptides', enzyme: 'Trypsin / chymotrypsin / carboxypeptidase', product: 'Short peptides & amino acids', physicalOnly: false },
        { nutrient: 'lipid', substrate: 'Emulsified triglycerides', enzyme: 'Pancreatic lipase', product: 'Fatty acids + glycerol / monoglycerides', physicalOnly: false },
      ],
      absorptionNote: 'Alkaline HCO3- neutralizes acidic chyme to optimum pH ~8.0 for pancreatic enzymes.',
    },
    {
      id: 'ileum',
      name: 'Ileum (Lower Small Intestine)',
      pH: 7.8,
      secretions: 'Intestinal brush-border enzymes (maltase, sucrase, lactase, dipeptidases, aminopeptidases)',
      mechanical: 'Villi & microvilli create enormous absorptive surface area with capillary network + central lacteal',
      reactions: [
        { nutrient: 'starch', substrate: 'Maltose / sucrose / lactose', enzyme: 'Maltase / sucrase / lactase', product: 'Monosaccharides (glucose, fructose, galactose)', physicalOnly: false },
        { nutrient: 'protein', substrate: 'Dipeptides / oligopeptides', enzyme: 'Dipeptidases / aminopeptidases', product: 'Free amino acids', physicalOnly: false },
        { nutrient: 'lipid', substrate: 'Fatty acids & monoglycerides', enzyme: 'Micelle diffusion -> chylomicron assembly', product: 'Absorbed into central lacteal (lymphatic vessel)', physicalOnly: false },
      ],
      absorptionNote: 'Monosaccharides & amino acids enter villus capillaries -> hepatic portal vein -> liver; lipids enter lacteals -> lymphatic system.',
    },
  ]);

  function digestionTransitModel({ meal = 'mixed', stageIndex = 0 } = {}) {
    const idx = clamp(Math.floor(Number(stageIndex) || 0), 0, GI_STAGES.length - 1);
    const mealType = ['mixed', 'starch', 'protein', 'lipid'].includes(meal) ? meal : 'mixed';
    const stage = GI_STAGES[idx];
    const activeReactions = stage.reactions.filter((r) => mealType === 'mixed' || r.nutrient === mealType);
    const cumulativePct = {
      starch: [20, 20, 75, 100][idx],
      protein: [0, 35, 75, 100][idx],
      lipid: [0, 0, 85, 100][idx],
    };
    return {
      meal: mealType,
      stageIndex: idx,
      stage,
      allStages: GI_STAGES,
      activeReactions,
      bileContainsEnzymes: false,
      cumulativeDigestionPct: cumulativePct,
      assumptions: ['Conceptual NIE 2017 human alimentary canal pH & enzyme sequence. Typical luminal pH values vary slightly with meal state.'],
    };
  }

  /* =========================================================================
   * LAB 02 EXPANSION — INTERACTIVE PEDIGREE DEDUCTION EXPLORER (Unit 06)
   * ========================================================================= */
  const PEDIGREE_CASES = Object.freeze({
    'autosomal-recessive': {
      id: 'autosomal-recessive',
      title: 'Case A: Unaffected Parents -> Affected Daughter',
      correctMode: 'autosomal-recessive',
      generations: [
        { gen: 'I', members: [{ id: 'I-1', sex: 'M', affected: false, carrier: true, x: 140, y: 42, geno: 'Aa' }, { id: 'I-2', sex: 'F', affected: false, carrier: true, x: 240, y: 42, geno: 'Aa' }] },
        { gen: 'II', members: [{ id: 'II-1', sex: 'M', affected: false, carrier: false, x: 90, y: 112, geno: 'A_' }, { id: 'II-2', sex: 'F', affected: true, carrier: false, x: 190, y: 112, geno: 'aa' }, { id: 'II-3', sex: 'M', affected: false, carrier: true, x: 290, y: 112, geno: 'Aa' }, { id: 'II-4', sex: 'F', affected: false, carrier: true, x: 380, y: 112, geno: 'Aa' }] },
        { gen: 'III', members: [{ id: 'III-1', sex: 'M', affected: true, carrier: false, x: 335, y: 182, geno: 'aa' }] },
      ],
      couples: [['I-1', 'I-2', ['II-1', 'II-2', 'II-3']], ['II-3', 'II-4', ['III-1']]],
      evaluations: {
        'autosomal-recessive': { consistent: true, verdict: 'CONSISTENT (Best fit)', reason: 'Unaffected heterozygous carriers I-1 (Aa) x I-2 (Aa) can have affected daughter II-2 (aa). Generation skipping is classic for autosomal recessive inheritance.' },
        'autosomal-dominant': { consistent: false, verdict: 'REFUTED by II-2', reason: 'Under autosomal dominant inheritance (full penetrance), an affected child (II-2) MUST have at least one affected parent. Both I-1 and I-2 are unaffected.' },
        'x-linked-recessive': { consistent: false, verdict: 'REFUTED by I-1 & II-2', reason: 'An affected daughter II-2 (XaXa) must inherit one Xa allele from her father I-1, making I-1 (XaY) affected. Yet I-1 is unaffected.' },
        'x-linked-dominant': { consistent: false, verdict: 'REFUTED by II-2', reason: 'A dominant X-linked allele cannot appear in II-2 when both parents I-1 and I-2 are unaffected.' },
      },
    },
    'autosomal-dominant': {
      id: 'autosomal-dominant',
      title: 'Case B: Vertical Transmission with Male-to-Male Inheritance',
      correctMode: 'autosomal-dominant',
      generations: [
        { gen: 'I', members: [{ id: 'I-1', sex: 'M', affected: true, carrier: false, x: 150, y: 42, geno: 'Aa' }, { id: 'I-2', sex: 'F', affected: false, carrier: false, x: 250, y: 42, geno: 'aa' }] },
        { gen: 'II', members: [{ id: 'II-1', sex: 'M', affected: true, carrier: false, x: 110, y: 112, geno: 'Aa' }, { id: 'II-2', sex: 'F', affected: false, carrier: false, x: 200, y: 112, geno: 'aa' }, { id: 'II-3', sex: 'F', affected: true, carrier: false, x: 300, y: 112, geno: 'Aa' }, { id: 'II-4', sex: 'F', affected: false, carrier: false, x: 380, y: 112, geno: 'aa' }] },
        { gen: 'III', members: [{ id: 'III-1', sex: 'M', affected: true, carrier: false, x: 110, y: 182, geno: 'Aa' }, { id: 'III-2', sex: 'F', affected: false, carrier: false, x: 200, y: 182, geno: 'aa' }] },
      ],
      couples: [['I-1', 'I-2', ['II-1', 'II-2', 'II-3']], ['II-1', 'II-2', ['III-1', 'III-2']]],
      evaluations: {
        'autosomal-dominant': { consistent: true, verdict: 'CONSISTENT (Best fit)', reason: 'Trait appears in every generation, affects both sexes, and shows male-to-male transmission (I-1 -> II-1 -> III-1).' },
        'x-linked-dominant': { consistent: false, verdict: 'REFUTED by I-1 -> II-1', reason: 'Fathers pass their Y chromosome (not X) to sons. Male-to-male transmission (I-1 -> II-1 and II-1 -> III-1) rules out X-linked dominant inheritance.' },
        'x-linked-recessive': { consistent: false, verdict: 'REFUTED by I-1 -> II-1 & II-3', reason: 'Cannot show father-to-son transmission without an affected/carrier unrelated mother in every mating; contradicts simple X-linked recessive transmission.' },
        'autosomal-recessive': { consistent: false, verdict: 'IMPLAUSIBLE (requires multiple unrelated carriers)', reason: 'Every affected generation with unaffected spouses would force every marrying-in spouse (I-2, II-2) to be an unrelated carrier; autosomal dominant is the direct match.' },
      },
    },
    'x-linked-recessive': {
      id: 'x-linked-recessive',
      title: 'Case C: Carrier Mother -> Affected Sons & Criss-Cross Skipping',
      correctMode: 'x-linked-recessive',
      generations: [
        { gen: 'I', members: [{ id: 'I-1', sex: 'M', affected: false, carrier: false, x: 150, y: 42, geno: 'X^H Y' }, { id: 'I-2', sex: 'F', affected: false, carrier: true, x: 250, y: 42, geno: 'X^H X^h' }] },
        { gen: 'II', members: [{ id: 'II-1', sex: 'F', affected: false, carrier: false, x: 80, y: 112, geno: 'X^H X^H' }, { id: 'II-2', sex: 'M', affected: true, carrier: false, x: 165, y: 112, geno: 'X^h Y' }, { id: 'II-3', sex: 'F', affected: false, carrier: true, x: 270, y: 112, geno: 'X^H X^h' }, { id: 'II-4', sex: 'M', affected: false, carrier: false, x: 365, y: 112, geno: 'X^H Y' }] },
        { gen: 'III', members: [{ id: 'III-1', sex: 'F', affected: false, carrier: true, x: 122, y: 182, geno: 'X^H X^h' }, { id: 'III-2', sex: 'M', affected: true, carrier: false, x: 317, y: 182, geno: 'X^h Y' }] },
      ],
      couples: [['I-1', 'I-2', ['II-2', 'II-3']], ['II-1', 'II-2', ['III-1']], ['II-3', 'II-4', ['III-2']]],
      evaluations: {
        'x-linked-recessive': { consistent: true, verdict: 'CONSISTENT (Best fit)', reason: 'Carrier mother I-2 (X^H X^h) passes X^h to affected son II-2 and carrier daughter II-3, who in turn passes X^h to affected grandson III-2. Only males affected; no father-to-son transmission.' },
        'autosomal-dominant': { consistent: false, verdict: 'REFUTED by II-2 & III-2', reason: 'Affected males II-2 and III-2 both have two unaffected parents, ruling out autosomal dominant inheritance.' },
        'x-linked-dominant': { consistent: false, verdict: 'REFUTED by II-2 & III-2', reason: 'Affected sons cannot arise from unaffected parents under X-linked dominant inheritance.' },
        'autosomal-recessive': { consistent: true, verdict: 'POSSIBLE ONLY IF I-1 & II-4 are unrelated carriers', reason: 'Cannot be strictly falsified without population rarity assumption, but X-linked recessive explains male-only expression and carrier mother transmission without forcing unrelated male II-4 to be a carrier.' },
      },
    },
  });

  function pedigreeAnalysisModel(caseId = 'autosomal-recessive', hypothesis = 'autosomal-recessive') {
    const kase = PEDIGREE_CASES[caseId] || PEDIGREE_CASES['autosomal-recessive'];
    const mode = kase.evaluations[hypothesis] ? hypothesis : kase.correctMode;
    return {
      caseId: kase.id,
      title: kase.title,
      correctMode: kase.correctMode,
      hypothesis: mode,
      evaluation: kase.evaluations[mode],
      allEvaluations: kase.evaluations,
      generations: kase.generations,
      couples: kase.couples,
      assumptions: ['Classical Mendelian complete-penetrance pedigree analysis (no de novo mutations, mosaicism, or consanguinity unless drawn).'],
    };
  }

  /* =========================================================================
   * BIOATLAS LK — 10-LAB RAPID EXAM SPRINT BANK (NIE 2017 Core Invariants)
   * ========================================================================= */
  const EXAM_SPRINT_BANK = Object.freeze([
    {
      id: 'sprint-01',
      labId: 'molecular-biology',
      unit: 'Unit 07',
      prompt: 'DNA template strand 3\'-TAC CCG ATT-5\' is transcribed and translated. What is the exact polypeptide produced?',
      options: ['Met - Gly - Stop (3 amino acids)', 'Met - Gly (2 amino acids; UAA stop codon adds no amino acid)', 'Tyr - Pro - Ile', 'Met - Pro - Gly'],
      answerIndex: 1,
      explanation: 'Template 3\'-TAC CCG ATT-5\' -> mRNA 5\'-AUG GGC UAA-3\'. AUG = Met, GGC = Gly, UAA = STOP (release factor binds; zero amino acid added).',
    },
    {
      id: 'sprint-02',
      labId: 'inheritance',
      unit: 'Unit 06',
      prompt: 'In a pedigree, two unaffected parents have an affected daughter. Which inheritance pattern is STRICTLY REFUTED?',
      options: ['Autosomal recessive', 'X-linked recessive (and all dominant modes)', 'Autosomal recessive only', 'Cannot refute any mode'],
      answerIndex: 1,
      explanation: 'An affected daughter under X-linked recessive (XaXa) MUST have an affected father (XaY), and dominant modes cannot skip unaffected parents.',
    },
    {
      id: 'sprint-03',
      labId: 'biotechnology',
      unit: 'Unit 07',
      prompt: 'A circular plasmid has 2 EcoRI restriction sites, while a linear DNA molecule also has 2 EcoRI sites. How many fragments result from complete EcoRI digestion of each?',
      options: ['Circular: 2 fragments; Linear: 3 fragments', 'Circular: 3 fragments; Linear: 2 fragments', 'Both yield 2 fragments', 'Both yield 3 fragments'],
      answerIndex: 0,
      explanation: 'On circular DNA, k cuts produce k fragments (2); on linear DNA, k internal cuts produce k + 1 fragments (3). Fragment lengths conserve total bp.',
    },
    {
      id: 'sprint-04',
      labId: 'cell-biology',
      unit: 'Unit 05',
      prompt: 'Which statement about bile in the human duodenum is strictly accurate under the NIE 2017 syllabus?',
      options: ['Bile contains lipase to hydrolyse triglycerides', 'Bile contains NO digestive enzymes; bile salts physically emulsify lipids to increase surface area', 'Bile acidifies chyme to pH 2.0', 'Bile hydrolyses maltose to glucose'],
      answerIndex: 1,
      explanation: 'Bile contains NaHCO3 (neutralizes chyme) and bile salts (physical emulsification), NEVER digestive enzymes. Pancreatic lipase performs chemical hydrolysis.',
    },
    {
      id: 'sprint-05',
      labId: 'energy-metabolism',
      unit: 'Unit 02',
      prompt: 'On a photosynthesis rate vs light intensity curve at low CO2, the curve plateaus early. Increasing CO2 raises the plateau because:',
      options: ['Light intensity was already saturating and CO2 had become the Blackman limiting factor', 'Chlorophyll was destroyed by excess light', 'Respiration stopped completely', 'Water potential dropped to zero'],
      answerIndex: 0,
      explanation: 'Blackman\'s Law: when a factor is no longer limiting (plateau), raising the actual limiting factor (CO2 or temperature) lifts the maximum rate.',
    },
    {
      id: 'sprint-06',
      labId: 'plant-physiology',
      unit: 'Unit 04',
      prompt: 'Why does a bubble potometer measure water UPTAKE rate rather than strictly exact transpiration rate?',
      options: ['Because a small fraction of absorbed water is used in photosynthesis and maintaining cell turgor', 'Because xylem moves water downwards only', 'Because phloem carries the transpiration stream', 'Because guard cells never close'],
      answerIndex: 0,
      explanation: 'A potometer tracks water uptake at the cut stem; ~1-2% of absorbed water is retained for photosynthesis and cell expansion rather than evaporated.',
    },
    {
      id: 'sprint-07',
      labId: 'cardiorespiratory',
      unit: 'Unit 05',
      prompt: 'During ventricular systole (ejection phase), which valve state and blood-vessel pairing is correct?',
      options: ['AV valves CLOSED, Semilunar valves OPEN; Pulmonary artery carries DEOXYGENATED blood to lungs', 'AV valves OPEN, Semilunar valves OPEN; Pulmonary artery carries oxygenated blood', 'AV valves CLOSED, Semilunar valves CLOSED throughout systole', 'Pulmonary vein carries deoxygenated blood into left atrium'],
      answerIndex: 0,
      explanation: 'High ventricular pressure slams AV valves shut (S1 sound) and opens semilunar valves. Pulmonary artery carries deoxygenated blood; pulmonary vein carries oxygenated blood.',
    },
    {
      id: 'sprint-08',
      labId: 'homeostasis',
      unit: 'Unit 05',
      prompt: 'During skeletal muscle sarcomere contraction (Sliding Filament Theory), which band dimension remains STRICTLY CONSTANT?',
      options: ['A-band (length of thick myosin filaments)', 'I-band', 'H-zone', 'Distance between adjacent Z-lines'],
      answerIndex: 0,
      explanation: 'Thin actin filaments slide past thick myosin filaments without either filament shortening: A-band stays constant (1.60 um), while I-band, H-zone, and Z-line spacing all decrease.',
    },
    {
      id: 'sprint-09',
      labId: 'homeostasis',
      unit: 'Unit 05',
      prompt: 'Around Day 12-13 of a 28-day menstrual cycle, what triggers the sudden anterior pituitary LH surge causing ovulation?',
      options: ['Sustained HIGH oestrogen switches pituitary control from negative to POSITIVE feedback', 'Falling progesterone directly triggers ovulation', 'Complete absence of FSH', 'hCG secretion before fertilization'],
      answerIndex: 0,
      explanation: 'Low/moderate oestrogen exerts negative feedback, but sustained high oestrogen from the mature Graafian follicle flips control to positive feedback -> LH surge -> Day 14 ovulation.',
    },
    {
      id: 'sprint-10',
      labId: 'microbiology-applied',
      unit: 'Units 05 & 09',
      prompt: 'A person previously exposed to Antigen A is later exposed simultaneously to Antigen A and novel Antigen B. Which antibody response occurs?',
      options: ['Fast, huge IgG secondary surge against Antigen A; slow, lower primary response against novel Antigen B', 'Fast secondary surge against both A and B equally', 'Slow primary response against both A and B', 'No antibodies against Antigen B because memory cells block it'],
      answerIndex: 0,
      explanation: 'Memory B lymphocytes are clonally specific to Antigen A (short ~1-2 day lag, ~100x IgG peak); novel Antigen B must trigger naive B-cell clonal selection (~5-7 day lag).',
    },
  ]);

  function scoreExamSprint(answers = {}) {
    let answered = 0;
    let correct = 0;
    const missedLabIds = [];
    const details = EXAM_SPRINT_BANK.map((q) => {
      const raw = answers[q.id];
      const hasAnswer = raw !== undefined && raw !== null && raw !== '';
      const chosen = hasAnswer ? Number(raw) : null;
      const isCorrect = hasAnswer && chosen === q.answerIndex;
      if (hasAnswer) answered += 1;
      if (isCorrect) correct += 1;
      else if (hasAnswer && !missedLabIds.includes(q.labId)) missedLabIds.push(q.labId);
      return { id: q.id, labId: q.labId, unit: q.unit, chosen, answerIndex: q.answerIndex, isCorrect, answered: hasAnswer, explanation: q.explanation };
    });
    return {
      total: EXAM_SPRINT_BANK.length,
      answered,
      unanswered: EXAM_SPRINT_BANK.length - answered,
      correct: answered > 0 ? correct : null, // Preserves blank (null) vs genuine zero (0)
      pct: answered > 0 ? round((correct / EXAM_SPRINT_BANK.length) * 100, 1) : null,
      missedLabIds,
      details,
    };
  }

  root.BioAtlasSimEngine = Object.freeze({
    MODEL_VERSION,
    CURRICULUM_MATRIX,
    UNIT05_ANNEX,
    CROSS_LAB_JOURNEYS,
    CODON_TABLE,
    RESTRICTION_ENZYMES,
    ACTION_POTENTIAL_STAGES,
    SRI_LANKA_ECOSYSTEMS,
    RBC_CIRCUIT,
    IMMUNITY_MATRIX,
    GI_STAGES,
    PEDIGREE_CASES,
    EXAM_SPRINT_BANK,
    createRng,
    cleanDna,
    transcribeAndTranslate,
    mutateAndCompare,
    monohybridCross,
    dihybridCross,
    aboCross,
    xLinkedCross,
    simulateOffspring,
    pedigreeAnalysisModel,
    gelMigrationDistance,
    restrictionDigest,
    pcrSimulate,
    osmosisModel,
    enzymeKinetics,
    magnificationCalc,
    cellDivisionStages,
    digestionTransitModel,
    photosynthesisRate,
    respirationLedger,
    transpirationModel,
    cardiacCycle,
    oxygenDissociationCurve,
    negativeFeedback,
    menstrualCycleModel,
    sarcomereModel,
    trophicEnergyFlow,
    naturalSelectionSim,
    microbialGrowthSim,
    immuneResponseModel,
    scoreExamSprint,
  });
})(globalThis);
