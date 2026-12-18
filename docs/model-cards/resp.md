# Experimental breathing rate

The camera tracks vertical motion inside the chest guide. The app resamples displacement, estimates a spectral peak, and checks it against a learned ranking of candidate rates spaced half a breath per minute apart. It asks for another recording if sampling stalls, quality falls below 0.3, the classifier has no positive candidate, or the estimates differ by more than 1.5 breaths per minute.

## Training and evaluation

The source is Pimentel et al., [BIDMC PPG and Respiration Dataset, version 1.0.0](https://physionet.org/content/bidmc/1.0.0/), PhysioNet, under the [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/). The derived coefficients are in the app. The recordings remain separate.

Run from the repository root with NumPy 2.0.2 and scikit-learn 1.6.1 using the original PhysioNet ZIP. This regenerates the coefficients.

```sh
python training/resp/train.py /path/to/bidmc-ppg-and-respiration-dataset-1.0.0.zip
```

Training used 885 nonoverlapping 20-second windows from records 1–40. Evaluation used 295 windows from records 41–53. Both readers needed at least three breath annotations and rates agreeing within two breaths per minute. This selection excludes ambiguous recordings. The input was differentiated impedance respiration downsampled to 10 Hz.

Mean absolute errors in breaths per minute on the selected windows were 0.51 for the logistic ranker alone and 0.48 for the simple spectral grid peak. The ranker did slightly worse, so the app uses it only to check agreement. The offline agreement filter retained 293 windows with a grid peak error of 0.44. This last comparison excludes two windows and omits the app's camera and quality checks.

**Phone accuracy is unknown.** These data came from hospital sensors. Periodic camera movement can mimic breathing, and clothing or low contrast can hide it. The browser test uses simulated motion. Prospective phone recordings with synchronized reference counts, device diversity and rejection-rate analysis are still needed. This feature cannot assess disease or urgency.
