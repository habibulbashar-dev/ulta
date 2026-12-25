# Ulta (উল্টা)

**A label checker for text datasets.** A dataset can be labelled with care and still have two label names exchanged. Ulta compares it with a second dataset and tells you if that seems to have happened.

[**Open Ulta**](https://habibulbashar-dev.github.io/ulta/)

![Ulta's first screen: a jar of chillies labelled Sadness and a jar of drops labelled Anger](docs/preview.png)

## What it does

1. Choose a dataset you trust and a dataset to check, both as CSV.
2. Match the label names that mean the same thing.
3. Read the answer: which names fit, which look exchanged, and sample comments so you can judge for yourself.

If two names look exchanged, Ulta gives you the line of pandas that swaps them, or a new CSV with the names swapped.

Everything runs in the browser. Your files are not uploaded. It works for any language that puts spaces between words.

## How it works

A small model (TF-IDF with a linear SVM, one per label) learns each label from the trusted dataset. It then scores the other dataset without looking at that dataset's labels. For every pair of names, Ulta compares the AUC with the names as they are and with the names exchanged. It redraws the comments 300 times to get a 95% interval.

The engine is `docs/core.js`: plain JavaScript, no libraries, usable in a page, a web worker or Node.

## Limits

- Two datasets can show a disagreement, not which side is wrong.
- A swap that affects less than about half of the rows is missed.
- With few comments, false alarms are common. Use 800 or more if you can.
- It does not find single comments that were labelled wrongly.

## Run it

Open `docs/index.html`, or:

```bash
python -m http.server -d docs
node tests/ulta.test.js
```

The example on the page uses made-up comments.

## Licence

MIT
