# Experimental face pulse

The selfie-camera screen estimates resting pulse over 30 seconds. MediaPipe BlazeFace locates a single face. The app samples both cheeks independently and uses the plane-orthogonal-to-skin (POS) method to reduce shared lighting variation. It displays a rate when the dominant pulse frequency agrees across cheeks and across the early and late portions of the scan. Tracking loss and sudden movement restart collection. A failed reading displays a retry message. Frames and results stay in memory.

The detector is Google's short-range float16 release 1. The app serves the detector and the pinned MediaPipe runtime locally. [Detector asset](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite) · [POS method, Wang et al.](https://doi.org/10.1109/TBME.2016.2609282)

## Recording replay

Nine distinct resting frontal webcam recordings from MCD-rPPG were replayed through Chromium's fake camera. Each clip began at frame 300, was cropped around the face, scaled to 320 × 320, and replayed at 30 fps using the source frame timestamps to estimate the original cadence. The comparison value was the strongest pulse-band frequency of the Hann-windowed synchronized contact PPG over frames 300–1199, rounded to bpm. Browser startup can shift the analysis window slightly. [MCD-rPPG, Egorov et al., 2025](https://huggingface.co/datasets/kyegorov/mcd_rppg)

| Recording | Reference bpm | App bpm |
| --- | ---: | ---: |
| 1020 | 71 | 71 |
| 1024 | 73 | 74 |
| 1035 | 66 | 66 |
| 1091 | 86 | Retry |
| 1097 | 95 | Retry |
| 1099 | 77 | Retry |
| 1113 | 78 | Retry |
| 1115 | 71 | Retry |
| 1149 | 70 | Retry |

Three of nine attempts produced an estimate. All three came from recordings examined during development. All six additional recordings prompted a retry. These observations establish limited feasibility. Accuracy on new users, across skin tones, and on physical phones still needs measurement against a simultaneous reference. The feature is intended for experimentation by adults at rest.
