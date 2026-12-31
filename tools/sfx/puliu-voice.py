"""噗溜喊「噗溜」的聲音：開源語音模型用女聲念一次，再調成小小一隻的嗓子。

產出 public/sfx/puliu.wav（平常）和 puliu-asleep.wav（夢話：同一副嗓子，慢一點、多一點氣音，音高不降）。
模型每次念都會差一點點，網站上放的是挑中的那一次；重跑會蓋掉它。喊多大聲在 src/app/shared/sfx/sfx.ts 調，不用重跑這支。

語音模型是 Kokoro-82M（https://huggingface.co/hexgrad/Kokoro-82M，Apache 2.0），聲音用 zf_xiaoni。
模型不放進 repo。要重做的話，下載 sherpa-onnx 打包好的那份解開：
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2

  pip install sherpa-onnx pyworld scipy numpy 'setuptools<81'
  python tools/sfx/puliu-voice.py <解開的 kokoro-multi-lang-v1_0 資料夾>
"""

import sys
import wave
from pathlib import Path

import numpy as np
import pyworld as world
import sherpa_onnx
from scipy.signal import butter, sosfiltfilt

OUT = Path(__file__).resolve().parents[2] / "public" / "sfx"
RATE = 24000
FRAME = 0.005  # 每格幾秒
XIAONI = 46  # zf_xiaoni 在模型裡的編號

PITCH = 2.2  # 音高是原聲的幾倍（約 480 Hz）
MOUTH = 1.27  # 嘴巴小多少：共鳴往上推幾倍，嗓子才像小小一隻，不是大人捏著喉嚨
MELODY = 0.3  # 原本的抑揚頓挫留多少：念「噗溜。」句尾會往下掉，壓平才不會突然變低
BRIGHT = 1.5  # 高頻補多少


def speak(model: Path) -> np.ndarray:
    m = f"{model}/"
    kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=m + "model.onnx",
        voices=m + "voices.bin",
        tokens=m + "tokens.txt",
        data_dir=m + "espeak-ng-data",
        dict_dir=m + "dict",
        lexicon=f"{m}lexicon-us-en.txt,{m}lexicon-zh.txt",
    )
    config = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=4)
    )
    said = sherpa_onnx.OfflineTts(config).generate("噗溜。", sid=XIAONI, speed=1.0)
    assert said.sample_rate == RATE
    x = np.asarray(said.samples, np.float64)
    return trim(x / np.abs(x).max() * 0.8)


def trim(x: np.ndarray) -> np.ndarray:
    """剪掉前後的安靜"""
    loud = np.where(np.convolve(np.abs(x), np.ones(120) / 120, "same") > 0.012)[0]
    return x[max(0, loud[0] - 60) : loud[-1] + 600]


def shape(x: np.ndarray, speed: float, breath: float, rise: float) -> np.ndarray:
    """拆成音高、嘴型、氣音三份，各自調過再合回去"""
    f0, t = world.harvest(x, RATE, f0_floor=120, f0_ceil=700, frame_period=FRAME * 1000)
    f0 = world.stonemask(x, f0, t, RATE)
    mouth = world.cheaptrick(x, f0, t, RATE)
    air = world.d4c(x, f0, t, RATE)

    voiced = f0 > 0
    middle = np.median(f0[voiced])
    pitch = np.where(voiced, middle * (np.maximum(f0, 1) / middle) ** MELODY * PITCH, 0)
    pitch *= 1 + rise * np.clip((np.linspace(0, 1, len(f0)) - 0.45) / 0.55, 0, 1) ** 1.4

    bins = np.arange(mouth.shape[1])
    small = np.array([np.exp(np.interp(bins / MOUTH, bins, np.log(m + 1e-16))) for m in mouth])
    air = np.array([np.interp(bins / MOUTH, bins, a) for a in air])
    air = np.clip(air + breath * np.clip(bins / bins[-1] * 3, 0, 1) * (1 - air), 0, 1)

    y = world.synthesize(pitch, small, air, RATE, FRAME * 1000 / speed)
    y = sosfiltfilt(butter(3, 170, "high", fs=RATE, output="sos"), y)  # 悶悶的低頻拿掉
    y[-1440:] *= np.linspace(1, 0, 1440)
    y += BRIGHT * sosfiltfilt(butter(2, 1800, "high", fs=RATE, output="sos"), y)
    return y * min(0.95 / np.abs(y).max(), 0.17 / np.sqrt((y**2).mean()))


def save(name: str, y: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / name), "wb") as f:
        f.setparams((1, 2, RATE, 0, "NONE", ""))
        f.writeframes((y * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    said = speak(Path(sys.argv[1]))
    save("puliu.wav", shape(said, speed=1.15, breath=0, rise=0.1))
    save("puliu-asleep.wav", shape(said, speed=0.98, breath=0.5, rise=0.05))
