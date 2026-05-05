# Naive Bayes Classification Learning Studio

This project is a dependency-free web application for learning Naive Bayes classification step by step.

## Features

- CSV upload and sample dataset loading
- dataset preview, shape, and type detection
- preprocessing with missing value handling, encoding, and scaling
- EDA with correlation, feature distributions, and class distribution
- Gaussian and Multinomial Naive Bayes from scratch
- train/test split and optional k-fold cross-validation
- learned priors, likelihood parameters, prediction vs actual classes, and inference explanation
- evaluation metrics: confusion matrix, accuracy, precision, recall, and F1 score

## Run locally

Open `index.html` directly in a browser.

If you prefer a local server:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Notes

- The app is fully client-side and does not require package installation.
- Use a class label target column for training.
- For categorical features, select `Label` or `One-Hot` encoding before training.
