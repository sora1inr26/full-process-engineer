from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path("packaging/app.ico")
out.parent.mkdir(parents=True, exist_ok=True)
size = 256
img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)
draw.rounded_rectangle([8, 8, 248, 248], radius=54, fill="#0a0e08", outline="#c8ff4d", width=9)
draw.rounded_rectangle([24, 24, 232, 232], radius=42, outline="#1d2a14", width=2)
font = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 88)
text = "FPE"
box = draw.textbbox((0, 0), text, font=font)
w = box[2] - box[0]
h = box[3] - box[1]
draw.text(((size - w) / 2, (size - h) / 2 - 6), text, fill="#c8ff4d", font=font)
draw.ellipse([196, 198, 218, 220], fill="#c8ff4d")
img.save("packaging/app-icon.png")
img.save(out, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(out.resolve(), out.stat().st_size)
