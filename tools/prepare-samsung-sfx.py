#!/usr/bin/env python3
"""Prepare Samsung's Tizen UI sounds for K-UI.

K-UI can use the TV's own system UI sounds, but they're Samsung's, so they
are not in this repo. If you have a copy of the firmware's
/usr/share/feedback/sound/operation/ folder (e.g. extracted from a Tizen TV
firmware dump), point this script at it:

    python3 tools/prepare-samsung-sfx.py /path/to/operation-folder [out-dir]

It writes trimmed, level-matched WAVs to sfx/samsung/ (git-ignored), which
the launcher then prefers over the CC0 fallback clicks in sfx/.

Accepts either the original names (move.wav, select.wav, ...) or flattened
dump names (root__usr__share__feedback__sound__operation__move.wav).
Needs: ffmpeg on PATH, Python 3 with numpy.
"""
import os
import subprocess
import sys
import wave

import numpy as np

RATE = 48000
UI_GAIN_DB = 8.0        # the UI family is mixed very quietly; raise it together
VI_PEAK_DB = -9.0       # the vi_* family is near full scale; bring it down to match
UI = ["move", "select", "back", "ime_select", "ime_backspace", "home_open"]
VI = ["vi_fail", "vi_success", "vi_reward"]


def find(src_dir, name):
    for f in os.listdir(src_dir):
        base = f.rsplit(".", 1)[0]
        if base == name or base.endswith("__operation__" + name):
            return os.path.join(src_dir, f)
    return None


def prepare(src, dst, gain_db=None, peak_db=None):
    pcm = subprocess.run(["ffmpeg", "-v", "quiet", "-i", src, "-ac", "2", "-ar", str(RATE),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(pcm, dtype=np.float32).reshape(-1, 2).copy()
    m = np.abs(x).max(1)
    pk = m.max() or 1.0
    on = np.where(m > pk * 0.01)[0][0]
    x = x[max(0, on - int(0.001 * RATE)):]                  # drop lead silence (keep 1 ms)
    env = np.convolve(np.abs(x).max(1), np.ones(240) / 240, mode="same")
    tail = np.where(env > pk * 0.001)[0]                    # keep the tail down to -60 dB
    if len(tail):
        x = x[: tail[-1] + int(0.02 * RATE)]
    fo = min(len(x), int(0.015 * RATE))
    x[-fo:] *= np.linspace(1, 0, fo)[:, None]               # short fade-out
    if gain_db is not None:
        x *= 10 ** (gain_db / 20)
    else:
        x *= 10 ** (peak_db / 20) / (np.abs(x).max() or 1.0)
    with wave.open(dst, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return len(x) / RATE


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    src_dir = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) == 3 else \
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sfx", "samsung")
    os.makedirs(out_dir, exist_ok=True)
    for name in UI + VI:
        src = find(src_dir, name)
        if not src:
            print(f"  missing {name} (that sound will use the CC0 fallback)")
            continue
        kw = {"gain_db": UI_GAIN_DB} if name in UI else {"peak_db": VI_PEAK_DB}
        dur = prepare(src, os.path.join(out_dir, name + ".wav"), **kw)
        print(f"  {name + '.wav':18} {dur * 1000:5.0f} ms")
    print("Done: " + out_dir)


if __name__ == "__main__":
    main()
