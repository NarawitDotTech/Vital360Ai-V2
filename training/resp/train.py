"""Fit a small spectral ranker on BIDMC impedance waveforms. See docs/model-cards/resp.md."""
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
import hashlib, json, sys
import numpy as np
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parents[2]
rates = np.arange(6, 42.1, .5)
# Columns correspond to the candidate, its second harmonic and its subharmonic.
def features(waves):
    time = np.arange(200) - 99.5
    centered = waves - waves.mean(1, keepdims=True)
    centered -= ((centered @ time) / (time @ time))[:,None] * time
    phase = (2 * np.pi / 600) * np.outer(time, np.r_[rates, rates*2, rates/2])
    powers = abs((centered * np.hanning(200)) @ np.exp(1j*phase))**2
    base, twice, half = np.split(powers, 3, axis=1)
    scale = np.maximum(1e-15, base.max(1, keepdims=True))
    pos = base / rates**2
    return np.stack([base/scale, pos/np.maximum(1e-15,pos.max(1,keepdims=True)),
                     np.minimum(1,twice/scale),np.minimum(1,half/scale),
                     base / np.maximum(1e-15,base.sum(1,keepdims=True))], axis=-1)

def dataset(path):
    prefix = 'bidmc-ppg-and-respiration-dataset-1.0.0/'
    with ZipFile(path) as z:
        sums = z.read(prefix+'SHA256SUMS.txt')
        assert hashlib.sha256(sums).hexdigest() == 'e28756681318a18d9c682a68cdff65efcaccb3ece40cfccd380540b77a3fdd6d'
        hashes = {line.split()[1]:line.split()[0] for line in sums.decode().splitlines()}
        def read(k):
            raw = z.read(prefix+k)
            assert hashlib.sha256(raw).hexdigest() == hashes[k]
            return raw
        for i in range(1,54):
            stem = f'bidmc_csv/bidmc_{i:02d}_'
            signals = BytesIO(read(stem+'Signals.csv'))
            names = signals.readline().decode().strip().replace(' ','').split(',')
            resp = np.loadtxt(signals,delimiter=',',usecols=names.index('RESP'))
            ann = np.genfromtxt(BytesIO(read(stem+'Breaths.csv')),delimiter=',',skip_header=1)
            for start in range(0,60000,2500):
                # Average cycle duration from complete annotated intervals in this window.
                labels = []
                for col in ann.T:
                    beats = col[(col>start) & (col<=start+2500)]
                    if len(beats)>=3 and np.all(np.diff(beats)>0):
                        labels.append(7500*(len(beats)-1)/(beats[-1]-beats[0]))
                if len(labels)!=2 or abs(labels[0]-labels[1])>2: continue
                segment = resp[start:start+2500]
                if not np.isfinite(segment).all() or np.ptp(segment)<1e-6: continue
                # Smooth to 10 Hz then differentiate to mimic inter-frame displacement.
                avg = segment.reshape(100,25)
                trace = np.stack((avg[:,:12].mean(1),avg[:,12:].mean(1)),axis=1).ravel()
                yield i, np.diff(trace,prepend=trace[0]), np.mean(labels)

ids, waves, target = map(np.array,zip(*dataset(sys.argv[1])))
x = features(waves)
train = ids<=40
y = abs(rates-target[:,None])<=1.5
clf = LogisticRegression(C=1,max_iter=500,random_state=0)
clf.fit(x[train].reshape(-1,x.shape[2]), y[train].ravel())
model = {'weights':clf.coef_[0].tolist(),'bias':clf.intercept_[0]}
scores = clf.decision_function(x[~train].reshape(-1,x.shape[2])).reshape(-1,len(rates))
index = scores.argmax(1)
est = rates[index]
base = rates[x[~train,:,0].argmax(1)]
test = target[~train]
def mae(a,b): return float(np.mean(abs(a-b)))
print('records, windows',len(set(ids[train])),len(set(ids[~train])),sum(train),sum(~train))
print('MAE peak, learned',mae(base,test),mae(est,test))
print('weights',model)
print('range',np.percentile(scores.max(1),[5,25,50,75,95]))
print('fraction within 2',np.mean(abs(est-test)<=2))
(ROOT/'src/inference/resp-weights.json').write_text(json.dumps(model,indent=2)+'\n')
assert np.isfinite(x).all() and np.isfinite(scores).all()
agree = (scores.max(1)>0) & (abs(est-base)<=1.5)
print('ranker agreement only, not full camera pipeline',sum(agree),mae(base[agree],test[agree]))
