import subprocess
import time
import urllib.request
import json
import sys

print("Starting uvicorn process...")
p = subprocess.Popen(
    [sys.executable, "-m", "uvicorn", "backend.app.main:app", "--host", "127.0.0.1", "--port", "8000"],
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True
)

time.sleep(3)

# Check if process is still alive
if p.poll() is not None:
    stdout, stderr = p.communicate()
    print("Process died immediately! Code:", p.returncode)
    print("STDOUT:", stdout)
    print("STDERR:", stderr)
    sys.exit(1)

try:
    print("Querying /api/status...")
    with urllib.request.urlopen("http://127.0.0.1:8000/api/status", timeout=5) as resp:
        data = json.loads(resp.read().decode())
        print("API STATUS:", data["status"], "Mock Mode:", data["mock_mode"])

    print("Querying /api/sleep-score/formula...")
    with urllib.request.urlopen("http://127.0.0.1:8000/api/sleep-score/formula", timeout=5) as resp:
        data = json.loads(resp.read().decode())
        print("FORMULA TITLE:", data["title"])

    print("Querying SPA / ...")
    with urllib.request.urlopen("http://127.0.0.1:8000/", timeout=5) as resp:
        html = resp.read().decode()
        print("SPA HTML Length:", len(html), "Contains Smart Pillow:", "Smart Pillow" in html)

    print("ALL HTTP PROBES SUCCESSFUL!")
finally:
    p.terminate()
    try:
        p.wait(timeout=3)
    except Exception:
        p.kill()
