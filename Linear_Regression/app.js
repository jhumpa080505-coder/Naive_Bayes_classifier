const state = {
  rawRows: [],
  processedRows: [],
  columns: [],
  targetColumn: "",
  selectedFeatures: [],
  preprocessMeta: null,
  model: null,
  metrics: null,
};

const sampleCsv = `StudyHours,Attendance,Assignments,Department,SubmittedProject,Result
2,60,3,Mechanical,No,Fail
3,65,4,Mechanical,No,Fail
4,70,4,Electrical,No,Fail
5,72,5,Electrical,Yes,Pass
5,75,6,Civil,Yes,Pass
6,80,6,Civil,Yes,Pass
7,82,7,Computer,Yes,Pass
8,85,7,Computer,Yes,Pass
8,88,8,Mechanical,Yes,Pass
9,90,9,Electrical,Yes,Pass
10,92,9,Computer,Yes,Pass
11,95,10,Civil,Yes,Pass`;

const el = {
  csvFile: document.getElementById("csvFile"),
  loadSampleBtn: document.getElementById("loadSampleBtn"),
  datasetSummary: document.getElementById("datasetSummary"),
  datasetPreview: document.getElementById("datasetPreview"),
  targetColumn: document.getElementById("targetColumn"),
  featureColumns: document.getElementById("featureColumns"),
  missingStrategy: document.getElementById("missingStrategy"),
  encodingStrategy: document.getElementById("encodingStrategy"),
  scalingStrategy: document.getElementById("scalingStrategy"),
  applyPreprocessingBtn: document.getElementById("applyPreprocessingBtn"),
  preprocessComparison: document.getElementById("preprocessComparison"),
  preprocessLog: document.getElementById("preprocessLog"),
  correlationTable: document.getElementById("correlationTable"),
  featureTargetPlots: document.getElementById("featureTargetPlots"),
  distributionPlots: document.getElementById("distributionPlots"),
  sampleComputation: document.getElementById("sampleComputation"),
  trainRatio: document.getElementById("trainRatio"),
  trainRatioLabel: document.getElementById("trainRatioLabel"),
  learningRate: document.getElementById("learningRate"),
  iterations: document.getElementById("iterations"),
  cvEnabled: document.getElementById("cvEnabled"),
  kFolds: document.getElementById("kFolds"),
  trainModelBtn: document.getElementById("trainModelBtn"),
  parameterOutput: document.getElementById("parameterOutput"),
  costChart: document.getElementById("costChart"),
  predictionChart: document.getElementById("predictionChart"),
  regressionPlot: document.getElementById("regressionPlot"),
  predictionForm: document.getElementById("predictionForm"),
  predictBtn: document.getElementById("predictBtn"),
  predictionExplanation: document.getElementById("predictionExplanation"),
  metricsOutput: document.getElementById("metricsOutput"),
};

function init() {
  el.csvFile.addEventListener("change", handleFileUpload);
  el.loadSampleBtn.addEventListener("click", () => loadDataset(parseCsv(sampleCsv)));
  el.applyPreprocessingBtn.addEventListener("click", applyPreprocessing);
  el.trainRatio.addEventListener("input", updateTrainRatioLabel);
  el.trainModelBtn.addEventListener("click", trainModel);
  el.predictBtn.addEventListener("click", predictNewSample);
  updateTrainRatioLabel();
  configureNaiveBayesControls();
}

function configureNaiveBayesControls() {
  const learningRateLabel = el.learningRate.closest("label");
  const iterationsLabel = el.iterations.closest("label");
  if (learningRateLabel) {
    learningRateLabel.childNodes[0].textContent = "Naive Bayes Variant ";
    el.learningRate.outerHTML = `<select id="learningRate">
      <option value="gaussian">Gaussian Naive Bayes</option>
      <option value="multinomial">Multinomial Naive Bayes</option>
    </select>`;
    el.learningRate = document.getElementById("learningRate");
  }
  if (iterationsLabel) {
    iterationsLabel.childNodes[0].textContent = "Laplace Smoothing ";
    el.iterations.outerHTML = `<input id="iterations" type="number" min="0" max="10" step="0.1" value="1">`;
    el.iterations = document.getElementById("iterations");
  }
}

function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => loadDataset(parseCsv(String(reader.result)));
  reader.readAsText(file);
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? "";
    });
    return row;
  });
}

function splitCsvLine(line) {
  const values = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else current += ch;
  }
  values.push(current.trim());
  return values.map((value) => value.replace(/^"|"$/g, ""));
}

function loadDataset(rows) {
  if (!rows.length) return;
  state.rawRows = rows;
  state.columns = Object.keys(rows[0]);
  state.processedRows = [];
  state.preprocessMeta = null;
  state.model = null;
  state.metrics = null;
  populateSelectors();
  renderDatasetSummary();
  resetDownstreamViews();
}

function populateSelectors() {
  const options = state.columns.map((column) => `<option value="${escapeHtml(column)}">${escapeHtml(column)}</option>`).join("");
  el.targetColumn.innerHTML = options;
  el.featureColumns.innerHTML = options;
  el.targetColumn.selectedIndex = state.columns.length - 1;
  state.targetColumn = el.targetColumn.value;
  Array.from(el.featureColumns.options).forEach((option) => {
    option.selected = option.value !== state.targetColumn;
  });
  syncFeatureSelection();
  el.targetColumn.onchange = () => {
    state.targetColumn = el.targetColumn.value;
    Array.from(el.featureColumns.options).forEach((option) => {
      if (option.value === state.targetColumn) option.selected = false;
    });
    syncFeatureSelection();
  };
  el.featureColumns.onchange = syncFeatureSelection;
}

function syncFeatureSelection() {
  state.selectedFeatures = Array.from(el.featureColumns.selectedOptions)
    .map((option) => option.value)
    .filter((value) => value !== state.targetColumn);
}

function renderDatasetSummary() {
  const types = inferColumnTypes(state.rawRows);
  el.datasetSummary.innerHTML = `
    <div class="metric-grid">
      <div class="metric"><span>Rows</span><strong>${state.rawRows.length}</strong></div>
      <div class="metric"><span>Columns</span><strong>${state.columns.length}</strong></div>
      <div class="metric"><span>Numeric</span><strong>${Object.values(types).filter((v) => v === "numeric").length}</strong></div>
      <div class="metric"><span>Categorical</span><strong>${Object.values(types).filter((v) => v === "categorical").length}</strong></div>
    </div>
    <h3>Detected Data Types</h3>
    ${renderTable(Object.entries(types).map(([column, type]) => ({ Column: column, Type: type })))}
  `;
  el.datasetPreview.innerHTML = `<h3>Preview (Head)</h3>${renderTable(state.rawRows.slice(0, 5))}`;
}

function inferColumnTypes(rows) {
  const types = {};
  state.columns.forEach((column) => {
    const values = rows.map((row) => row[column]).filter((value) => value !== "");
    const numericCount = values.filter((value) => !Number.isNaN(Number(value))).length;
    types[column] = values.length && numericCount === values.length ? "numeric" : "categorical";
  });
  return types;
}

function applyPreprocessing() {
  if (!state.rawRows.length) return;
  state.targetColumn = el.targetColumn.value;
  syncFeatureSelection();
  if (!state.selectedFeatures.length) {
    el.preprocessComparison.innerHTML = `<div class="placeholder">Choose at least one feature column.</div>`;
    return;
  }

  const raw = state.rawRows.map((row) => ({ ...row }));
  const types = inferColumnTypes(raw);
  const hasCategoricalFeature = state.selectedFeatures.some((feature) => types[feature] === "categorical");
  if (hasCategoricalFeature && el.encodingStrategy.value === "none") {
    el.preprocessComparison.innerHTML = `<div class="placeholder">Categorical features require Label or One-Hot encoding before training.</div>`;
    return;
  }

  const logs = [];
  imputeMissing(raw, types, logs);
  const encoded = encodeRows(raw, types, logs);
  const scaled = scaleRows(encoded.rows, encoded.featureNames, logs);

  state.processedRows = scaled.rows;
  state.preprocessMeta = {
    originalFeatureNames: state.selectedFeatures.slice(),
    featureNames: scaled.featureNames,
    featureStats: scaled.featureStats,
    encoders: encoded.encoders,
    targetColumn: state.targetColumn,
    classes: [...new Set(scaled.rows.map((row) => row[state.targetColumn]))],
    encodingStrategy: el.encodingStrategy.value,
    scalingStrategy: el.scalingStrategy.value,
  };

  el.preprocessComparison.innerHTML = `
    <div class="stack">
      <div><h3>Before</h3>${renderTable(state.rawRows.slice(0, 4))}</div>
      <div><h3>After</h3>${renderTable(state.processedRows.slice(0, 4))}</div>
    </div>
  `;
  el.preprocessLog.innerHTML = logs.length ? `<ul>${logs.map((log) => `<li>${log}</li>`).join("")}</ul>` : `<div class="placeholder">No changes applied.</div>`;
  renderEda();
  renderPredictionInputs();
}

function imputeMissing(rows, types, logs) {
  if (el.missingStrategy.value !== "mean") {
    logs.push("Missing value handling skipped. Empty values remain unchanged.");
    return;
  }
  [...state.selectedFeatures, state.targetColumn].forEach((column) => {
    const present = rows.map((row) => row[column]).filter((value) => value !== "");
    if (!present.length) return;
    const fill = types[column] === "numeric" ? average(present.map(Number)) : mode(present);
    rows.forEach((row) => {
      if (row[column] === "") row[column] = String(fill);
    });
    logs.push(`Imputed ${column} using ${types[column] === "numeric" ? "mean" : "mode"} = ${formatCell(fill)}.`);
  });
}

function encodeRows(rows, types, logs) {
  const strategy = el.encodingStrategy.value;
  const encoders = {};
  const featureNames = [];
  const encodedRows = rows.map(() => ({}));

  state.selectedFeatures.forEach((feature) => {
    if (types[feature] === "numeric" || strategy === "none") {
      featureNames.push(feature);
      encodedRows.forEach((row, index) => {
        row[feature] = Number(rows[index][feature]);
      });
      return;
    }

    const uniqueValues = [...new Set(rows.map((row) => row[feature]))];
    encoders[feature] = uniqueValues;

    if (strategy === "label") {
      featureNames.push(feature);
      encodedRows.forEach((row, index) => {
        row[feature] = uniqueValues.indexOf(rows[index][feature]);
      });
      logs.push(`Label encoded ${feature}: ${uniqueValues.map((value, idx) => `${value} -> ${idx}`).join(", ")}.`);
    }

    if (strategy === "onehot") {
      uniqueValues.forEach((value) => featureNames.push(`${feature}_${value}`));
      encodedRows.forEach((row, index) => {
        uniqueValues.forEach((value) => {
          row[`${feature}_${value}`] = rows[index][feature] === value ? 1 : 0;
        });
      });
      logs.push(`One-hot encoded ${feature} into ${uniqueValues.length} binary columns.`);
    }
  });

  encodedRows.forEach((row, index) => {
    row[state.targetColumn] = String(rows[index][state.targetColumn]);
  });

  return { rows: encodedRows, featureNames, encoders };
}

function scaleRows(rows, featureNames, logs) {
  const strategy = el.scalingStrategy.value;
  if (strategy === "none") {
    logs.push("Scaling skipped. Gaussian Naive Bayes can use original numeric units.");
    return { rows, featureNames, featureStats: {} };
  }
  const scaledRows = rows.map((row) => ({ ...row }));
  const featureStats = {};
  featureNames.forEach((feature) => {
    const values = rows.map((row) => Number(row[feature]));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const meanValue = average(values);
    const std = standardDeviation(values, meanValue);
    featureStats[feature] = { min, max, mean: meanValue, std };
    scaledRows.forEach((row) => {
      if (strategy === "standard") row[feature] = std === 0 ? 0 : (row[feature] - meanValue) / std;
      if (strategy === "normalize") row[feature] = max === min ? 0 : (row[feature] - min) / (max - min);
    });
  });
  logs.push(strategy === "standard" ? "Applied standardization: z = (x - mean) / std." : "Applied normalization: x' = (x - min) / (max - min).");
  return { rows: scaledRows, featureNames, featureStats };
}

function renderEda() {
  if (!state.processedRows.length || !state.preprocessMeta) return;
  const numericColumns = state.preprocessMeta.featureNames;
  el.correlationTable.innerHTML = renderCorrelationTable(state.processedRows, numericColumns);
  el.distributionPlots.innerHTML = renderDistributions(state.processedRows, numericColumns);
  el.featureTargetPlots.innerHTML = renderClassDistribution(state.processedRows, state.targetColumn);
}

function trainModel() {
  if (!state.processedRows.length || !state.preprocessMeta) {
    el.parameterOutput.innerHTML = `<div class="placeholder">Apply preprocessing before training.</div>`;
    return;
  }

  const featureNames = state.preprocessMeta.featureNames;
  const dataset = state.processedRows.map((row) => ({
    x: featureNames.map((feature) => Number(row[feature])),
    y: String(row[state.targetColumn]),
  }));
  const trainRatio = Number(el.trainRatio.value) / 100;
  const splitIndex = Math.min(dataset.length - 1, Math.max(1, Math.floor(dataset.length * trainRatio)));
  const trainSet = dataset.slice(0, splitIndex);
  const testSet = dataset.slice(splitIndex);
  const variant = el.learningRate.value;
  const alpha = Number(el.iterations.value);
  const model = variant === "multinomial" ? trainMultinomialNb(trainSet, featureNames, alpha) : trainGaussianNb(trainSet, featureNames, alpha);
  state.model = { ...model, featureNames, variant, alpha };

  const predictions = testSet.map((sample) => predictWithModel(sample.x, state.model).prediction);
  const metrics = calculateClassificationMetrics(testSet.map((sample) => sample.y), predictions, model.classes);
  const cvScores = el.cvEnabled.value === "yes" ? runCrossValidation(dataset, Number(el.kFolds.value), variant, alpha, featureNames) : null;
  state.metrics = { ...metrics, cvScores };

  renderModelOutput(state.model);
  renderTrainingVisuals(state.model, trainSet, testSet, predictions);
  renderMetrics(metrics, cvScores);
  renderWorkedSample();
}

function trainGaussianNb(dataset, featureNames, alpha) {
  const classes = [...new Set(dataset.map((sample) => sample.y))];
  const priors = {};
  const stats = {};
  classes.forEach((klass) => {
    const rows = dataset.filter((sample) => sample.y === klass);
    priors[klass] = (rows.length + alpha) / (dataset.length + alpha * classes.length);
    stats[klass] = featureNames.map((feature, index) => {
      const values = rows.map((sample) => sample.x[index]);
      const meanValue = average(values);
      const variance = average(values.map((value) => (value - meanValue) ** 2)) || 1e-9;
      return { feature, mean: meanValue, variance };
    });
  });
  return { type: "Gaussian Naive Bayes", classes, priors, stats };
}

function trainMultinomialNb(dataset, featureNames, alpha) {
  const classes = [...new Set(dataset.map((sample) => sample.y))];
  const priors = {};
  const probabilities = {};
  classes.forEach((klass) => {
    const rows = dataset.filter((sample) => sample.y === klass);
    const totals = new Array(featureNames.length).fill(0);
    rows.forEach((sample) => sample.x.forEach((value, index) => {
      totals[index] += Math.max(0, value);
    }));
    const denominator = totals.reduce((sum, value) => sum + value, 0) + alpha * featureNames.length;
    priors[klass] = (rows.length + alpha) / (dataset.length + alpha * classes.length);
    probabilities[klass] = totals.map((value, index) => ({
      feature: featureNames[index],
      probability: denominator === 0 ? 1 / featureNames.length : (value + alpha) / denominator,
    }));
  });
  return { type: "Multinomial Naive Bayes", classes, priors, probabilities };
}

function predictWithModel(featureValues, model) {
  const logPosteriors = {};
  model.classes.forEach((klass) => {
    let score = Math.log(model.priors[klass] || 1e-12);
    if (model.variant === "multinomial") {
      model.probabilities[klass].forEach((entry, index) => {
        score += Math.max(0, featureValues[index]) * Math.log(entry.probability || 1e-12);
      });
    } else {
      model.stats[klass].forEach((entry, index) => {
        score += Math.log(gaussianPdf(featureValues[index], entry.mean, entry.variance) || 1e-12);
      });
    }
    logPosteriors[klass] = score;
  });
  const prediction = Object.entries(logPosteriors).sort((a, b) => b[1] - a[1])[0][0];
  return { prediction, logPosteriors };
}

function gaussianPdf(x, meanValue, variance) {
  const safeVariance = Math.max(variance, 1e-9);
  const exponent = Math.exp(-((x - meanValue) ** 2) / (2 * safeVariance));
  return (1 / Math.sqrt(2 * Math.PI * safeVariance)) * exponent;
}

function runCrossValidation(dataset, k, variant, alpha, featureNames) {
  const foldSize = Math.max(1, Math.floor(dataset.length / k));
  const scores = [];
  for (let fold = 0; fold < k; fold += 1) {
    const start = fold * foldSize;
    const end = fold === k - 1 ? dataset.length : start + foldSize;
    const validation = dataset.slice(start, end);
    const training = [...dataset.slice(0, start), ...dataset.slice(end)];
    if (!validation.length || !training.length) continue;
    const model = variant === "multinomial" ? trainMultinomialNb(training, featureNames, alpha) : trainGaussianNb(training, featureNames, alpha);
    model.variant = variant;
    const predictions = validation.map((sample) => predictWithModel(sample.x, model).prediction);
    scores.push(calculateClassificationMetrics(validation.map((sample) => sample.y), predictions, model.classes));
  }
  return scores;
}

function calculateClassificationMetrics(actual, predicted, classes) {
  if (!actual.length) return { accuracy: null, precision: null, recall: null, f1: null, matrix: [] };
  const allClasses = [...new Set([...classes, ...actual, ...predicted])];
  const matrix = allClasses.map((actualClass) => {
    const row = { Actual: actualClass };
    allClasses.forEach((predictedClass) => {
      row[`Predicted ${predictedClass}`] = actual.filter((value, index) => value === actualClass && predicted[index] === predictedClass).length;
    });
    return row;
  });
  const correct = actual.filter((value, index) => value === predicted[index]).length;
  const perClass = allClasses.map((klass) => {
    const tp = actual.filter((value, index) => value === klass && predicted[index] === klass).length;
    const fp = actual.filter((value, index) => value !== klass && predicted[index] === klass).length;
    const fn = actual.filter((value, index) => value === klass && predicted[index] !== klass).length;
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    return { precision, recall, f1 };
  });
  return {
    accuracy: correct / actual.length,
    precision: average(perClass.map((score) => score.precision)),
    recall: average(perClass.map((score) => score.recall)),
    f1: average(perClass.map((score) => score.f1)),
    matrix,
  };
}

function renderModelOutput(model) {
  const priorRows = model.classes.map((klass) => ({ Class: klass, "Prior P(class)": round(model.priors[klass], 4) }));
  const classParameterTables = model.classes.map((klass) => {
    const entries = model.variant === "multinomial" ? model.probabilities[klass] : model.stats[klass];
    const rows = entries.map((entry) => (
      model.variant === "multinomial"
        ? { Class: klass, Feature: entry.feature, "Likelihood P(feature|class)": round(entry.probability, 4) }
        : { Class: klass, Feature: entry.feature, Mean: round(entry.mean, 4), Variance: round(entry.variance, 4) }
    ));
    return `<div><h4>Class: ${escapeHtml(klass)}</h4>${renderTable(rows)}</div>`;
  }).join("");
  el.parameterOutput.innerHTML = `<h3>Priors</h3>${renderTable(priorRows)}<h3>Class-wise Parameters</h3><div class="stack">${classParameterTables}</div>`;
}

function renderTrainingVisuals(model, trainSet, testSet, predictions) {
  el.costChart.innerHTML = renderProbabilityBars(model);
  el.predictionChart.innerHTML = testSet.length ? renderTable(testSet.map((sample, index) => ({ Actual: sample.y, Predicted: predictions[index] }))) : `<div class="placeholder">Test data is empty. Reduce the train ratio or use a larger dataset.</div>`;
  el.regressionPlot.innerHTML = `<div class="placeholder">${model.type} selected. The model multiplies independent feature likelihoods with the class prior, then chooses the class with the highest posterior score.</div>`;
}

function renderWorkedSample() {
  if (!state.model || !state.processedRows.length) return;
  const sample = state.processedRows[0];
  const vector = state.model.featureNames.map((feature) => Number(sample[feature]));
  const result = predictWithModel(vector, state.model);
  const rows = buildProbabilitySteps(vector, state.model);
  el.sampleComputation.innerHTML = `
    <p><strong>Formula:</strong> P(class | x) is proportional to P(class) multiplied by every P(feature | class).</p>
    ${renderTable(rows)}
    <p>Actual class = ${escapeHtml(sample[state.targetColumn])}</p>
    <p class="success"><strong>Predicted class:</strong> ${escapeHtml(result.prediction)}</p>`;
}

function buildProbabilitySteps(vector, model) {
  const rows = [];
  model.classes.forEach((klass) => {
    rows.push({ Class: klass, Step: "Prior", Value: round(model.priors[klass], 6), "Log Score": round(Math.log(model.priors[klass] || 1e-12), 6) });
    if (model.variant === "multinomial") {
      model.probabilities[klass].forEach((entry, index) => {
        rows.push({ Class: klass, Step: `${entry.feature} likelihood`, Value: `${round(vector[index], 4)} * log(${round(entry.probability, 6)})`, "Log Score": round(Math.max(0, vector[index]) * Math.log(entry.probability || 1e-12), 6) });
      });
    } else {
      model.stats[klass].forEach((entry, index) => {
        const likelihood = gaussianPdf(vector[index], entry.mean, entry.variance);
        rows.push({ Class: klass, Step: `${entry.feature} Gaussian likelihood`, Value: round(likelihood, 6), "Log Score": round(Math.log(likelihood || 1e-12), 6) });
      });
    }
  });
  return rows;
}

function renderPredictionInputs() {
  if (!state.preprocessMeta) return;
  el.predictionForm.innerHTML = state.preprocessMeta.originalFeatureNames.map((feature) => `
    <label>${escapeHtml(feature)}
      <input type="text" name="${escapeHtml(feature)}" placeholder="Enter ${escapeHtml(feature)}">
    </label>
  `).join("");
}

function predictNewSample() {
  if (!state.model || !state.preprocessMeta) {
    el.predictionExplanation.innerHTML = `<div class="placeholder">Train the model before prediction.</div>`;
    return;
  }
  const rawInput = {};
  state.preprocessMeta.originalFeatureNames.forEach((feature) => {
    rawInput[feature] = el.predictionForm.elements[feature].value.trim();
  });
  const engineered = transformSingleSample(rawInput);
  const vector = state.model.featureNames.map((feature) => Number(engineered[feature]));
  const result = predictWithModel(vector, state.model);
  const scoreRows = Object.entries(result.logPosteriors).map(([klass, score]) => ({ Class: klass, "Log Posterior Score": round(score, 6) }));
  el.predictionExplanation.innerHTML = `
    <p><strong>Input after preprocessing:</strong></p>
    ${renderTable([engineered])}
    <p><strong>Posterior comparison:</strong></p>
    ${renderTable(scoreRows)}
    <p class="success"><strong>Final predicted class:</strong> ${escapeHtml(result.prediction)}</p>`;
}

function transformSingleSample(sample) {
  const processed = {};
  state.preprocessMeta.originalFeatureNames.forEach((feature) => {
    const encoderValues = state.preprocessMeta.encoders[feature];
    const rawValue = sample[feature];
    if (!encoderValues) {
      processed[feature] = Number(rawValue);
      return;
    }
    if (state.preprocessMeta.encodingStrategy === "label") processed[feature] = encoderValues.indexOf(rawValue);
    if (state.preprocessMeta.encodingStrategy === "onehot") {
      encoderValues.forEach((value) => {
        processed[`${feature}_${value}`] = rawValue === value ? 1 : 0;
      });
    }
  });

  state.preprocessMeta.featureNames.forEach((feature) => {
    if (!(feature in processed)) processed[feature] = Number(sample[feature]);
  });

  if (state.preprocessMeta.scalingStrategy !== "none") {
    state.preprocessMeta.featureNames.forEach((feature) => {
      const stats = state.preprocessMeta.featureStats[feature];
      if (!stats) return;
      if (state.preprocessMeta.scalingStrategy === "standard") processed[feature] = stats.std === 0 ? 0 : (processed[feature] - stats.mean) / stats.std;
      if (state.preprocessMeta.scalingStrategy === "normalize") processed[feature] = stats.max === stats.min ? 0 : (processed[feature] - stats.min) / (stats.max - stats.min);
    });
  }
  return processed;
}

function renderMetrics(metrics, cvScores) {
  const cards = `
    <div class="metric-grid">
      <div class="metric"><span>Accuracy</span><strong>${formatMetric(metrics.accuracy)}</strong></div>
      <div class="metric"><span>Precision</span><strong>${formatMetric(metrics.precision)}</strong></div>
      <div class="metric"><span>Recall</span><strong>${formatMetric(metrics.recall)}</strong></div>
      <div class="metric"><span>F1 Score</span><strong>${formatMetric(metrics.f1)}</strong></div>
    </div>`;
  const cvHtml = cvScores ? renderTable(cvScores.map((score, index) => ({ Fold: index + 1, Accuracy: round(score.accuracy, 4), Precision: round(score.precision, 4), Recall: round(score.recall, 4), F1: round(score.f1, 4) }))) : `<p class="hint">Cross-validation disabled for this run.</p>`;
  el.metricsOutput.innerHTML = `${cards}<h3>Confusion Matrix</h3>${renderTable(metrics.matrix)}<h3>Cross-Validation Results</h3>${cvHtml}`;
}

function renderCorrelationTable(rows, columns) {
  if (!columns.length) return `<div class="placeholder">No numeric features available.</div>`;
  const data = columns.map((rowColumn) => {
    const entry = { Feature: rowColumn };
    columns.forEach((colColumn) => {
      entry[colColumn] = round(correlation(rows.map((r) => Number(r[rowColumn])), rows.map((r) => Number(r[colColumn]))), 3);
    });
    return entry;
  });
  return renderTable(data);
}

function renderDistributions(rows, columns) {
  return `<div class="viz-grid">${columns.map((column) => `
    <div class="viz-card">
      <p class="mini-title">${escapeHtml(column)}</p>
      ${renderHistogram(rows.map((row) => Number(row[column])))}
    </div>
  `).join("")}</div>`;
}

function renderClassDistribution(rows, targetColumn) {
  const counts = {};
  rows.forEach((row) => {
    counts[row[targetColumn]] = (counts[row[targetColumn]] || 0) + 1;
  });
  return renderBarChart(Object.entries(counts).map(([label, value]) => ({ label, value })));
}

function renderProbabilityBars(model) {
  return `<div class="viz-grid">${model.classes.map((klass) => `
    <div class="viz-card">
      <p class="mini-title">Prior: ${escapeHtml(klass)}</p>
      ${renderBarChart([{ label: klass, value: model.priors[klass] }])}
    </div>
  `).join("")}</div>`;
}

function renderHistogram(values) {
  const bins = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = max - min || 1;
  const counts = new Array(bins).fill(0);
  values.forEach((value) => {
    const index = Math.min(bins - 1, Math.floor(((value - min) / width) * bins));
    counts[index] += 1;
  });
  const maxCount = Math.max(...counts) || 1;
  const bars = counts.map((count, index) => {
    const barWidth = 220 / bins;
    const x = index * barWidth + 8;
    const height = (count / maxCount) * 100;
    return `<rect x="${x}" y="${110 - height}" width="${barWidth - 8}" height="${height}" rx="6" fill="#9d3c1f"></rect>`;
  }).join("");
  return `<svg viewBox="0 0 240 120" aria-label="histogram">${bars}</svg>`;
}

function renderBarChart(items) {
  const maxValue = Math.max(...items.map((item) => item.value)) || 1;
  const barHeight = 22;
  const rows = items.map((item, index) => {
    const width = (item.value / maxValue) * 150;
    const y = 16 + index * 34;
    return `<text x="8" y="${y + 15}" fill="#625a52" font-size="9">${escapeHtml(item.label)}</text><rect x="84" y="${y}" width="${width}" height="${barHeight}" rx="6" fill="#1a6d73"></rect><text x="${90 + width}" y="${y + 15}" fill="#625a52" font-size="9">${round(item.value, 3)}</text>`;
  }).join("");
  return `<svg viewBox="0 0 240 ${Math.max(70, items.length * 38)}">${rows}</svg>`;
}

function renderTable(rows) {
  if (!rows.length) return `<div class="placeholder">No data available.</div>`;
  const columns = Object.keys(rows[0]);
  const head = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
  const body = rows.map((row) => `<tr>${columns.map((column) => `<td>${formatCell(row[column])}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function resetDownstreamViews() {
  ["preprocessComparison", "preprocessLog", "correlationTable", "featureTargetPlots", "distributionPlots", "parameterOutput", "costChart", "predictionChart", "regressionPlot", "predictionExplanation", "metricsOutput", "sampleComputation"].forEach((key) => {
    el[key].innerHTML = `<div class="placeholder">Waiting for the previous step.</div>`;
  });
  el.predictionForm.innerHTML = "";
}

function updateTrainRatioLabel() {
  const train = Number(el.trainRatio.value);
  el.trainRatioLabel.textContent = `${train}% train / ${100 - train}% test`;
}

function average(values) {
  return values.reduce((sum, value) => sum + Number(value), 0) / values.length;
}

function mode(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function standardDeviation(values, meanValue) {
  return Math.sqrt(average(values.map((value) => (value - meanValue) ** 2)));
}

function correlation(xValues, yValues) {
  const xMean = average(xValues);
  const yMean = average(yValues);
  const numerator = xValues.reduce((sum, x, index) => sum + ((x - xMean) * (yValues[index] - yMean)), 0);
  const xDenominator = Math.sqrt(xValues.reduce((sum, x) => sum + ((x - xMean) ** 2), 0));
  const yDenominator = Math.sqrt(yValues.reduce((sum, y) => sum + ((y - yMean) ** 2), 0));
  return numerator / ((xDenominator * yDenominator) || 1);
}

function round(value, digits = 2) {
  return Number(value).toFixed(digits).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

function formatMetric(value) {
  return value === null ? "N/A" : round(value, 4);
}

function formatCell(value) {
  return typeof value === "number" ? round(value, 4) : escapeHtml(String(value));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

init();
