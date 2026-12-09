#!/usr/bin/env bash
set -euo pipefail

apt-get update -qq
apt-get install -y -qq --no-install-recommends ffmpeg git
python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
  torch==2.4.1 torchaudio==2.4.1 torchvision==0.19.1
python -m pip install --no-cache-dir \
  numpy==1.26.3 transformers==4.46.3 peft==0.15.2 accelerate==1.5.2 \
  huggingface_hub==0.30.1 timm==0.4.12 einops==0.7.0 torchlibrosa==0.1.0 \
  librosa==0.10.2.post1 PyYAML==6.0.2 tqdm==4.67.1
exec python -u -c "$1"
