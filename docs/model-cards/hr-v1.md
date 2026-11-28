# Model card: hr-v1.1 (fingertip heart rate, PPG, classical signal processing)

**Status:** school-project screening aid. **Not a medical device, not a diagnosis.** It reports a resting pulse rate from a fingertip-over-camera video, or says "uncertain". It does not detect arrhythmia, and gives no SpO2 or blood-pressure value. No weights: pure TypeScript (`src/inference/hr.ts`, `fft.ts`), 1.5 ms per 25 s recording on a desktop CPU (not measured on a phone).

## Method
1. Capture (`src/capture/ppg.ts`): per-frame mean **red** of a 48 px down-scaled frame, torch on, resampled to 30 Hz. Frames are read and discarded.
2. Gates: finger coverage >= 80 % of frames (`isFingerFrame`), at least 10 s left after the settling drop, motion (> 15 % of 1 s windows with a burst > 3x the median peak-to-peak).
3. Drop the first **4 s** (was 2 s; auto exposure and finger pressure settle), linear detrend, zero-phase FFT band-pass 0.7-3.5 Hz (42-210 bpm).
4. Per segment: Hann-windowed zero-padded spectrum, strongest line (log-parabolic interpolation), SNR of the peak + harmonics against the rest of the band -> quality 0..1; cross-check against a beat-interval estimate (local maxima >= 0.6 period apart, 30 % outlier rule). If the two disagree by more than max(5 bpm, 8 %) quality is capped at 0.25.
5. **New in v1.1**
   - *Sub-window fusion*: recordings of >= 12 s (after the settle drop) are also analysed in overlapping sub-windows (10 s, 8 s for shorter, hop 2.5 s). The rate that >= 40 % of the sub-windows agree on (within 8 bpm of their median) is accepted even if the single long spectrum is smeared by a drifting rate or a bad stretch. The whole-window spectrum is kept when it agrees (sharper), else the sub-window mean is used.
   - *Sub-harmonic correction* (`correctSubHarmonic`): a peak below 57 bpm whose 2nd harmonic is at least half as strong moves to 2f.
   - *Low-rate guard*: a rate below 55 bpm is only reported at quality >= 0.9 (was 0.3). Slow-drift residue piles up at the bottom of the band: on BUT PPG development windows 241 of 243 accepted answers below 50 bpm were wrong.
6. Result `bpm` (0 = "uncertain", `issue` = noFinger | motion | weak), tiers: 50-100 green, 40-49 / 101-120 amber, else red (unchanged).

## Data (per-frame channel means; raw video is not needed, our pipeline only uses frame means)
Stored in `/home/user/ml/ppg/` (outside the repo, never committed).

| Dataset | Source | Licence | What | Used for |
|---|---|---|---|---|
| **MTHS** (Samavati, Farvardin, Ghaffari 2022, arXiv 2204.08989) | https://github.com/MahdiFarvardin/MEDVSE (`MTHS/Data`, per-subject `signal_x.npy` R,G,B means at 30 Hz, `label_x.npy` HR+SpO2 at 1 Hz from a pulse oximeter) | CC BY-NC-ND 4.0 (research/education only, not redistributed here) | 62 subjects (35 M / 27 F), iPhone 5s, torch on, 26-134 s each, raw videos only on e-mail request, not used | tuning (dev, 41 subjects) and held-out test (21 subjects) |
| **BUT PPG v2.0.0** (Nemcova et al. 2021/2024) | https://physionet.org/content/butppg/2.0.0/ , doi 10.13026/tn53-8153 | CC BY 4.0 | 3 888 recordings of 10 s, 50 subjects (25 F / 25 M, 19-76 y), Xiaomi Mi9 / Huawei P20 Pro, 30 fps, red-channel mean; reference HR = median of ECG R-R (Bittium Faros); annotator quality flag; some recordings with motion | 10 s only: cross-device check, subject split like MTHS (dev 33 / test 17 subjects) |

Only 10 s per clip means BUT PPG cannot test 15 s or 30 s. Not found / not usable: Kaggle (not reachable), the MTHS raw videos (e-mail only).
Splits are by **subject** (every 3rd subject by sorted id is held out); thresholds and fusion parameters were chosen on dev only, then the test column was read.

## Evaluation protocol
Non-overlapping windows of W seconds from each MTHS recording at 30 fps, fed to the exact `estimateHeartRate` (the harness transpiles `hr.ts` unchanged: `/home/user/ml/ppg/harness`). Reference = mean oximeter HR over the analysed span (window minus settle drop). Errors are over **accepted** estimates; "rejected" = "uncertain". "Correct of all" = windows that returned a value within 5 bpm / all windows (the usable yield). Bland-Altman = bias and 95 % limits of agreement (accepted only).

### MTHS, held-out test subjects (21), new hr-v1.1 vs old (as shipped)
| W | N win. | rejected old -> new | MAE old -> new | RMSE old -> new | within 5 bpm (accepted) old -> new | correct of all old -> new | BA bias, LoA (new) |
|---|---|---|---|---|---|---|---|
| 10 s | 155 | 25.8 % -> 27.1 % | 4.73 -> 3.75 | 8.69 -> 5.34 | 74.8 -> 76.1 % | 55.5 -> 55.5 % | -0.96, [-11.3, +9.4] |
| 15 s | 102 | 38.2 % -> 34.3 % | 3.56 -> 2.98 | 7.58 -> 4.43 | 81.0 -> 85.1 % | 50.0 -> 55.9 % | -1.29, [-9.7, +7.1] |
| 20 s | 75 | 46.7 % -> 30.7 % | 2.37 -> 2.71 | 3.52 -> 4.11 | 92.5 -> 90.4 % | 49.3 -> 62.7 % | -1.08, [-8.9, +6.8] |
| **25 s** | 54 | 46.3 % -> 18.5 % | 1.76 -> 2.50 | 2.88 -> 4.02 | 96.6 -> 90.9 % | 51.9 -> 74.1 % | -1.54, [-8.9, +5.8] |
| 30 s | 49 | 59.2 % -> 24.5 % | 1.34 -> 2.05 | 1.77 -> 2.93 | 100 -> 89.2 % | 40.8 -> 67.3 % | -1.13, [-6.5, +4.3] |

All 62 subjects (dev + test) pooled, new: 10 s MAE 4.33 / rej 38.3 %; 15 s 3.74 / 41.1 %; 20 s 2.64 / 39.1 %; 25 s 3.33 / 30.8 %; 30 s 2.17 / 37.2 % (old: rej 35.6, 44.5, 48.4, 59.6, 66.4 %). Test sets are small (49-155 windows), so differences of a few points are within noise. v1.1 accepts many more windows (the old gate threw away 46-66 % of 25-30 s recordings), so its accepted-set MAE is slightly higher than the old, much stricter, accepted set on test; on pooled data the MAE is lower than before at every length (15 s 4.23 -> 3.74, 20 s 3.73 -> 2.64, 25 s 3.65 -> 3.33, 30 s 3.22 -> 2.17).

### BUT PPG (10 s, other phones), held-out test subjects (17), new vs old
| Subset | N | rejected old -> new | MAE old -> new | within 5 bpm (accepted) old -> new | BA bias, LoA (new) |
|---|---|---|---|---|---|
| rest, annotator "good" | 210 | 47.6 % -> 49.0 % | 3.51 -> 2.38 | 90.0 -> 93.5 % | -0.37, [-8.6, +7.9] |
| rest, annotator "unusable" | 626 | 79.4 % -> 89.6 % | 22.9 -> 12.5 | 12.4 -> 26.2 % | (bad data, not an accuracy claim) |
| with movement | 356 | 78.1 % -> 88.5 % | 22.4 -> 8.1 | 33.3 -> 65.9 % | (bad data) |

Reading: on clean recordings the estimator is within 5 bpm in 93 % of accepted readings (MAE 2.4, LoA about +-8 bpm), but it still returns a (mostly wrong) number for about 10 % of recordings the annotators call unusable and 12 % of those with movement. Quality gating remains the weak point.

### Duration choice (15 s vs 30 s)
Using the held-out and pooled data: 15 s gives MAE ~3.0-3.7 and 56 % usable-correct (test); 25-30 s gives MAE 2.0-3.3 and 67-74 %. The yield (share of attempts that return a correct rate) peaks at **25 s** (pooled 61.5 %, test 74.1 %; 20 s 55.8 %, 30 s 56.2 % pooled, 15 s 48.3 %), accuracy of 30 s is similar. 25 s is kept (`HrCapture.SECONDS = 25`, i18n strings already say 25 seconds): 15 s loses accuracy and yield, 30 s costs 5 s more for no yield gain.

## Dev-only ablations behind the choices
- Frequency-weighted peak picking, harmonic-sum scoring and autocorrelation did not beat the plain spectral peak (dev within 5 bpm, ungated: 60-68 % vs 50-69 %).
- Median of 8-10 s sub-window estimates (the shipped fusion) cut rejection at 25 / 30 s on dev from 67 / 71 % to 37 / 44 %, with lower MAE.
- Settle drop 2 -> 4 s: first-window MAE at 15 s 8.6 -> 4.5.
- The low-rate guard removed 68 % of the wrong (> 10 bpm) accepted answers on dev (417 -> 135, mostly BUT clips flagged unusable or with motion) while losing 6 of 488 correct ones (grid on dev: threshold 55 bpm, quality 0.9).

## Limitations
- **Red channel saturates on MTHS** (mean red 240-254 of 255 for most subjects: iPhone 5s torch). With the old code at 25 s the green channel gave 90.7 % within 5 bpm (54 accepted windows) vs 87.3 % for red (63 accepted), so a green fallback for saturated frames is a possible future change; real-phone performance may be better or worse than reported, and the app was not changed to use green.
- Resting adults only. Subjects: MTHS 62 people (35 M / 27 F), BUT PPG 50 people aged 19-76; skin tone, dark-skin and cold-finger effects not evaluated. Young children, exercise and high rates (>130 bpm: rare in both sets) are not validated. Rates below 55 bpm are accepted only with a very clean signal, so true bradycardia mostly shows as "uncertain".
- **Motion**: only gross bursts are detected; steady shaking or tremor at a pulse-like frequency passes as a pulse (11-16 % of BUT movement clips were accepted, and about half of those were wrong). Hold still.
- **iPhone / Safari has no torch control**: without the flash the finger is lit by room light, red-ness and SNR drop, and the finger check often fails. Not tested here (MTHS used an iPhone 5s with torch on); expect more "uncertain" results.
- **Arrhythmia is not detected**: irregular rhythms may give a number, a rejection or an average; no rhythm claim is made.
- Reference HR is a pulse oximeter mean (MTHS), ECG median (BUT): neither is a gold-standard beat-by-beat match to the camera window.
- MTHS and BUT PPG are research datasets with 1-3 devices; app capture (browser frame timing, 48 px down-scale, resampling) was not run end-to-end on them.
- Small test sets (21 and 17 subjects); confidence intervals are wide.
