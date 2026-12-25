"""Look at a walking video's footage without opening the editor.

Give it the footage lane as JSON (a list of clips with url, startMs,
durationMs, trimStartMs). `node draft.mjs read <id> <folder>` writes it as
lane.json. Until Claude's key is live, dump it from the database:

  psql "$URL" -At -c "select timeline->'tracks'->1->'clips' from video_project_videos where id='<id>'" > lane.json

Then, from a scratchpad folder:

  python3 frames.py lane.json sheets            # a frame every 4s, 48 to a sheet
  python3 frames.py lane.json still             # stretches of 6s+ that barely change
  python3 frames.py lane.json seconds 430 500   # one frame a second

Frames are named by the second on the timeline. ffmpeg is /opt/homebrew/bin/ffmpeg.
"""
import concurrent.futures as cf, json, os, subprocess, sys
from collections import defaultdict

FFMPEG = "/opt/homebrew/bin/ffmpeg"
lane = json.load(open(sys.argv[1]))
mode = sys.argv[2]
clips = [c for c in lane if c.get("kind") == "video" and c.get("url")]

def at(t):
    """The clip and file time under timeline second t."""
    for c in clips:
        s = c["startMs"] / 1000
        if s <= t < s + c["durationMs"] / 1000:
            return c, c["trimStartMs"] / 1000 + (t - s) * c.get("speed", 1)
    return None, None

def grab(times, folder, width=240):
    os.makedirs(folder, exist_ok=True)
    jobs = []
    for t in times:
        c, ft = at(t)
        if c:
            jobs.append([FFMPEG, "-v", "error", "-ss", f"{ft:.2f}", "-i", c["url"], "-frames:v", "1",
                         "-vf", f"scale={width}:-2", "-q:v", "6", "-y", f"{folder}/f_{int(t):05d}.jpg"])
    with cf.ThreadPoolExecutor(12) as ex:
        list(ex.map(subprocess.run, jobs))

def tile(folder, out, cols, rows):
    subprocess.run([FFMPEG, "-v", "error", "-pattern_type", "glob", "-i", f"{folder}/f_*.jpg",
                    "-vf", f"tile={cols}x{rows}", "-q:v", "5", "-y", out])

end = max(c["startMs"] + c["durationMs"] for c in clips) / 1000
if mode == "sheets":
    start = min(c["startMs"] for c in clips) / 1000
    times = [start + 1 + 4 * i for i in range(int((end - start) / 4))]
    for k in range(0, len(times), 48):
        folder = f"scan/s{k // 48 + 1:02d}"
        grab(times[k:k + 48], folder)
        tile(folder, f"scan/sheet_{k // 48 + 1:02d}.jpg", 8, 6)
        print(f"scan/sheet_{k // 48 + 1:02d}.jpg starts at {int(times[k]) // 60}:{int(times[k]) % 60:02d}")
elif mode == "seconds":
    a, b = int(sys.argv[3]), int(sys.argv[4])
    folder = f"fine/{a}-{b}"
    grab(range(a, b), folder, 192)
    tile(folder, f"fine/{a}-{b}.jpg", 10, (b - a + 9) // 10)
    print(f"fine/{a}-{b}.jpg, rows of 10 seconds from {a}")
elif mode == "still":
    W, H, FPS = 32, 18, 4
    per_second = defaultdict(list)
    for c in clips:
        start = c["startMs"] / 1000
        proc = subprocess.run([FFMPEG, "-v", "error", "-ss", str(c["trimStartMs"] / 1000), "-t", str(c["durationMs"] / 1000),
                               "-i", c["url"], "-vf", f"fps={FPS},scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
                              capture_output=True)
        data, prev = proc.stdout, None
        for i in range(len(data) // (W * H)):
            frame = data[i * W * H:(i + 1) * W * H]
            if prev is not None:
                per_second[int(start + i / FPS)].append(sum(abs(x - y) for x, y in zip(frame, prev)) / len(frame))
            prev = frame
    level = {s: sorted(v)[len(v) // 2] for s, v in per_second.items()}
    run = None
    fmt = lambda s: f"{s // 60}:{s % 60:02d}"
    for s in sorted(level) + [None]:
        if s is not None and level[s] < 8:
            run = run or [s, s]
            run[1] = s
            continue
        if run and run[1] - run[0] + 1 >= 6:
            print(f"{fmt(run[0])} to {fmt(run[1])} ({run[1] - run[0] + 1}s)")
        run = None
