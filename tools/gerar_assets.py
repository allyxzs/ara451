#!/usr/bin/env python3
"""Gera assets/print.png e assets/demo.gif (820x460) do ARA 451 Antena.

Desenha o rádio de mesa antigo com os números REAIS da saída de
`bin/ara451 demo --json` — nada de valor inventado na arte.
Requer Pillow (só para gerar os assets; a ferramenta em si é Node puro).
"""
import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
LARGURA, ALTURA = 820, 460

FONTE_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FONTE_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONTE_SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONTE_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
FONTE_MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def fonte(caminho, tamanho):
    return ImageFont.truetype(caminho, tamanho)


def dados_demo():
    saida = subprocess.run(
        [str(RAIZ / "bin" / "ara451"), "demo", "--json"],
        capture_output=True, text=True, check=True,
    )
    return json.loads(saida.stdout)


def desenhar(rel, progresso, on_air_ligado=True):
    """progresso 0..1: agulha varre até a nota e o boletim aparece."""
    r = rel["resumo"]
    img = Image.new("RGB", (LARGURA, ALTURA), (36, 24, 17))
    d = ImageDraw.Draw(img)

    # Gabinete de madeira em arco.
    d.rounded_rectangle([30, 18, 790, 442], radius=42, fill=(107, 68, 35),
                        outline=(58, 36, 19), width=6)
    d.rounded_rectangle([30, 18, 790, 442], radius=42, outline=(58, 36, 19), width=6)
    for x in range(70, 780, 46):  # veios da madeira
        d.line([x, 30, x - 14, 430], fill=(92, 56, 27), width=3)

    # Placa de latão + ON AIR.
    d.rounded_rectangle([70, 44, 470, 118], radius=10, fill=(201, 162, 74),
                        outline=(138, 109, 31), width=3)
    d.text((270, 66), "ARA 451 · ANTENA", font=fonte(FONTE_SERIF, 31),
           fill=(58, 42, 8), anchor="mm")
    d.text((270, 98), "No ar, sem cair.", font=fonte(FONTE_SERIF, 18),
           fill=(90, 66, 16), anchor="mm")
    cor_onair = (140, 26, 16) if on_air_ligado else (92, 32, 24)
    if on_air_ligado:
        d.rounded_rectangle([556, 38, 756, 112], radius=12, fill=(255, 90, 60))
    d.rounded_rectangle([566, 46, 746, 104], radius=9, fill=cor_onair,
                        outline=(93, 15, 8), width=3)
    d.text((656, 76), "ON AIR", font=fonte(FONTE_MONO_B, 34),
           fill=(255, 227, 222) if on_air_ligado else (190, 150, 140), anchor="mm")

    # Mostrador creme com escala e agulha.
    d.rounded_rectangle([70, 136, 750, 238], radius=18, fill=(246, 232, 196),
                        outline=(58, 36, 19), width=4)
    x0, x1, y_base = 110, 710, 206
    for valor in range(0, 101, 5):
        x = x0 + (x1 - x0) * valor / 100
        altura_tick = 18 if valor % 25 == 0 else 10
        d.line([x, y_base, x, y_base - altura_tick], fill=(109, 76, 47), width=2)
    for valor in (0, 25, 50, 75, 100):
        x = x0 + (x1 - x0) * valor / 100
        d.text((x, y_base - 34), str(valor), font=fonte(FONTE_MONO_B, 17),
               fill=(74, 51, 25), anchor="mm")
    d.text((x0 + 26, y_base + 16), "fora do ar", font=fonte(FONTE_SANS, 13),
           fill=(122, 90, 48), anchor="mm")
    d.text(((x0 + x1) // 2, y_base + 16), "chiado", font=fonte(FONTE_SANS, 13),
           fill=(122, 90, 48), anchor="mm")
    d.text((x1 - 34, y_base + 16), "sinal limpo", font=fonte(FONTE_SANS, 13),
           fill=(122, 90, 48), anchor="mm")
    nota_atual = r["nota"] * progresso
    x_agulha = x0 + (x1 - x0) * nota_atual / 100
    d.line([x_agulha, y_base + 4, x_agulha, y_base - 52], fill=(179, 38, 30), width=4)
    d.ellipse([x_agulha - 8, y_base - 4, x_agulha + 8, y_base + 12], fill=(58, 36, 19))
    d.text((410, 152), f"nota {r['nota']}/100 · faixa {r['faixa']} ({r['rotuloSinal']})",
           font=fonte(FONTE_SANS_B, 19), fill=(59, 42, 24), anchor="mm")

    # Grade do alto-falante.
    d.rounded_rectangle([70, 258, 250, 414], radius=14, fill=(78, 48, 22),
                        outline=(58, 36, 19), width=4)
    for gy in range(278, 406, 17):
        for gx in range(90, 240, 17):
            d.ellipse([gx - 3, gy - 3, gx + 3, gy + 3], fill=(44, 26, 10))

    # VU meters: sinal (nota) e chiado (achados).
    for i, (rotulo, fracao) in enumerate([
        ("SINAL", r["nota"] / 100),
        ("CHIADO", min(20, r["achados"]) / 20),
    ]):
        vx = 272 + i * 148
        d.rounded_rectangle([vx, 258, vx + 132, 414], radius=12,
                            fill=(246, 232, 196), outline=(58, 36, 19), width=4)
        cx, cy = vx + 66, 372
        d.arc([cx - 52, cy - 52, cx + 52, cy + 52], start=200, end=340,
              fill=(109, 76, 47), width=3)
        d.text((vx + 112, 282), "+3", font=fonte(FONTE_MONO_B, 15),
               fill=(179, 38, 30), anchor="mm")
        angulo = math.radians(-50 + 100 * fracao * progresso)
        px, py = cx + 74 * math.sin(angulo), cy - 74 * math.cos(angulo)
        d.line([cx, cy, px, py], fill=(46, 32, 19), width=3)
        d.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=(58, 36, 19))
        d.text((cx, 398), rotulo, font=fonte(FONTE_SANS_B, 15),
               fill=(74, 51, 25), anchor="mm")

    # Boletim em papel com os primeiros achados reais.
    d.rounded_rectangle([576, 258, 750, 414], radius=8, fill=(253, 246, 221),
                        outline=(138, 109, 31), width=3)
    d.text((592, 276), "BOLETIM", font=fonte(FONTE_SANS_B, 15),
           fill=(93, 58, 28), anchor="lm")
    visiveis = max(1, round(len(rel["achados"]) * progresso))
    cores = {"alta": (179, 38, 30), "media": (201, 106, 18), "baixa": (138, 109, 31)}
    y = 302
    for achado in rel["achados"][:4]:
        if rel["achados"].index(achado) >= visiveis:
            break
        d.rounded_rectangle([592, y - 9, 646, y + 9], radius=3,
                            fill=cores[achado["severidade"]])
        d.text((619, y), achado["codigo"], font=fonte(FONTE_MONO_B, 11),
               fill=(255, 248, 225), anchor="mm")
        d.text((654, y), achado["caminho"].split("/")[-1].removesuffix(".ts")[:14],
               font=fonte(FONTE_MONO, 10), fill=(59, 42, 24), anchor="lm")
        y += 24
    d.text((592, 398),
           f"{r['achados']} achados · {r['canaisOrfaos']} órfãos",
           font=fonte(FONTE_MONO_B, 12), fill=(93, 58, 28), anchor="lm")
    return img


def main():
    rel = dados_demo()
    print_final = desenhar(rel, 1.0, on_air_ligado=True)
    print_final.save(RAIZ / "assets" / "print.png")

    quadros = []
    total = 18
    for i in range(total):
        t = i / (total - 1)
        progresso = 1 - (1 - t) ** 2  # desacelera ao pousar na nota
        quadros.append(desenhar(rel, progresso, on_air_ligado=(i % 6 != 5)))
    quadros += [quadros[-1]] * 6  # segura o quadro final
    quadros[0].save(
        RAIZ / "assets" / "demo.gif",
        save_all=True, append_images=quadros[1:],
        duration=130, loop=0, optimize=True,
    )
    print(f"print.png e demo.gif gerados ({LARGURA}x{ALTURA}, {len(quadros)} quadros)")


if __name__ == "__main__":
    sys.exit(main())
