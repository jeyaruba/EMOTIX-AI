# EMOTIX AI
## Run (Windows, Python 3.11)
1. Extract the ZIP and open the folder in VS Code.
2. In the terminal: `.\setup.bat` then `.\run.bat`
3. Open http://127.0.0.1:5000

macOS/Linux: `python3.11 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && python backend/app.py`

Internet is needed: models download on first use, and the browser loads Three.js, Chart.js and fonts online.

## Models and limits
- Face: DeepFace emotion model (7 classes).
- Voice: superb/wav2vec2-base-superb-er (4 classes, trained on acted English speech).
- Text: j-hartmann/emotion-english-distilroberta-base (7 classes, English).

## Troubleshooting
- `py -3.11` not found: install Python 3.11.
- Model download fails: check the connection and retry.
- Camera or mic blocked: use 127.0.0.1 and allow access.
- Port in use: change `port=5000` in backend/app.py.
