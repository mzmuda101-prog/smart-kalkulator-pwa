"""Texo (FormulaNet, alephpi; wagi AGPL-3.0) w PyTorch: koder HGNetV2 + rzut 2048->384 + dekoder MBart (2 warstwy), do douczania na MPS.
Wagi: ~/datasets/texo/model.safetensors. Wejście modelu: obraz 384x384 z tego samego przygotowania co w apce (prep.mjs: whiten, clean, deskew,
trim, toTensor), czyli to, co widzi worker; tu jako uint8 (odwrotność normalizacji toTensor), 3 kanały = ta sama szarość.
venv (poza repo): ~/.venvs/texo-distill (torch, transformers, safetensors, numpy, pillow)."""
import json
import re
from pathlib import Path

import numpy as np
import torch
from safetensors.torch import load_file

ROOT = Path(__file__).resolve().parents[2]
TEXO = Path.home() / "datasets/texo"
S, MEAN, STD, BOS, EOS, PAD, MAXT, NV = 384, 0.7931, 0.1738, 0, 2, 1, 200, 687


def vocab():
    return json.load(open(ROOT / "models/texo-int8/vocab.json"))


def to_input(u8):
    """uint8 [B,384,384] -> float [B,3,384,384] (jak toTensor: (x/255-mean)/std, trzy równe kanały)."""
    x = (u8.float() / 255 - MEAN) / STD
    return x[:, None].expand(-1, 3, -1, -1)


def _hf_key(k):
    k = re.sub(r"^stem\.", "embedder.", k)
    k = re.sub(r"^stages\.", "encoder.stages.", k)
    k = k.replace("aggregation_squeeze_conv", "aggregation.0").replace("aggregation_excitation_conv", "aggregation.1")
    return k.replace(".bn.", ".normalization.").replace(".conv.weight", ".convolution.weight")


class Texo(torch.nn.Module):
    def __init__(self):
        super().__init__()
        from transformers import HGNetV2Backbone, HGNetV2Config, MBartConfig, MBartForCausalLM
        cfg = json.load(open(TEXO / "config.json"))
        e = cfg["encoder"]["stage_config"]
        st = [e[f"stage{i}"] for i in (1, 2, 3, 4)]  # [in, mid, out, blocks, layers, kernel, downsample, light]
        self.enc = HGNetV2Backbone(HGNetV2Config(
            stem_channels=cfg["encoder"]["stem_channels"], stage_in_channels=[s[0] for s in st], stage_mid_channels=[s[1] for s in st],
            stage_out_channels=[s[2] for s in st], stage_num_blocks=[s[3] for s in st], stage_numb_of_layers=[s[4] for s in st],
            stage_kernel_size=[s[5] for s in st], stage_downsample=[s[6] for s in st], stage_light_block=[s[7] for s in st], out_features=["stage4"]))
        d = MBartConfig(**cfg["decoder"])
        d.is_decoder, d.add_cross_attention, d.is_encoder_decoder = True, True, False
        self.dec = MBartForCausalLM(d)
        self.proj = torch.nn.Linear(2048, 384)

    @classmethod
    def pretrained(cls):
        m = cls()
        sd = load_file(str(TEXO / "model.safetensors"))
        enc = {_hf_key(k[len("encoder."):]): v for k, v in sd.items() if k.startswith("encoder.")}
        r = m.enc.load_state_dict(enc, strict=True)
        r2 = m.dec.load_state_dict({k[len("decoder."):]: v for k, v in sd.items() if k.startswith("decoder.")}, strict=False)
        assert not [k for k in r2.missing_keys if "embed_positions" not in k], r2
        m.proj.load_state_dict({"weight": sd["enc_to_dec_proj.weight"], "bias": sd["enc_to_dec_proj.bias"]})
        return m

    def encode(self, u8):
        f = self.enc(to_input(u8)).feature_maps[-1]  # [B,2048,12,12]
        return self.proj(f.flatten(2).transpose(1, 2))  # [B,144,384]

    def forward(self, u8, ids):
        return self.dec(input_ids=ids, encoder_hidden_states=self.encode(u8)).logits

    @torch.no_grad()
    def greedy(self, u8):
        """Paczka obrazów -> lista (tokeny, czy był koniec); z pamięcią KV (bez niej MPS trzyma bufory każdej długości)."""
        h = self.encode(u8)
        b, dev = h.shape[0], h.device
        ids = torch.full((b, 1), BOS, dtype=torch.long, device=dev)
        done = torch.zeros(b, dtype=torch.bool, device=dev)
        past = None
        for _ in range(MAXT):
            o = self.dec(input_ids=ids[:, -1:], encoder_hidden_states=h, past_key_values=past, use_cache=True)
            past = o.past_key_values
            nxt = o.logits[:, -1].argmax(-1)
            nxt = torch.where(done, torch.full_like(nxt, PAD), nxt)
            ids = torch.cat([ids, nxt[:, None]], 1)
            done |= nxt == EOS
            if done.all():
                break
        res = []
        for row in ids[:, 1:].tolist():
            ended = EOS in row
            res.append((row[:row.index(EOS)] if ended else row, ended))
        return res


def to_latex(ids, voc):
    """Tokeny Texo -> LaTeX jak w apce (readSecond): \\rarr, \\infin, ~ jako odstęp."""
    s = " ".join(voc[i] for i in ids if i >= 4)
    return re.sub(r"\\rarr\b", r"\\to ", re.sub(r"\\infin\b", r"\\infty ", s)).replace("~", " ")


def device():
    return "mps" if torch.backends.mps.is_available() else "cpu"
