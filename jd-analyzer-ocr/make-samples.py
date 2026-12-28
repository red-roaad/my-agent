from PIL import Image, ImageDraw, ImageFont

FONT_PATH = "/System/Library/Fonts/AppleSDGothicNeo.ttc"
INK = "#1b1f24"
MUTED = "#5b6470"
ACCENT = "#2f5d8a"
SOFT = "#eef2f6"


def font(size):
    return ImageFont.truetype(FONT_PATH, size)


def make_sample(path, width, height, margin, title_size, body_size, heading_size):
    img = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(img)
    y = margin

    draw.text((margin, y), "채용 공고", font=font(22), fill=MUTED)
    y += 40
    draw.text((margin, y), "한빛커머스", font=font(26), fill=ACCENT)
    y += 46
    draw.text((margin, y), "[한빛커머스] 커머스기획 담당자 채용", font=font(title_size), fill=INK)
    y += title_size + 44
    draw.line((margin, y, width - margin, y), fill="#d9dee5", width=2)
    y += 42

    sections = [
        ("담당 업무", [
            "커머스 프로모션 기획·운영",
            "판매 데이터 확인 및 보고",
            "상품·마케팅 팀과 협업해 프로모션 운영",
        ]),
        ("자격 요건", [
            "기획·데이터 관련 경력 3년 이상",
            "스프레드시트 활용 가능자",
        ]),
        ("우대 사항", [
            "이커머스 운영 경험",
            "SQL 사용 가능자",
        ]),
        ("학력", ["무관"]),
        ("고용 형태", ["정규직"]),
    ]

    for heading, items in sections:
        draw.text((margin, y), heading, font=font(heading_size), fill=ACCENT)
        y += heading_size + 22
        for item in items:
            draw.text((margin + 18, y), "- " + item, font=font(body_size), fill=INK)
            y += body_size + 34
        y += 34

    footer = "본 공고와 이미지는 테스트용 가상 자료입니다."
    draw.text((margin, height - margin - 40), footer, font=font(20), fill=MUTED)
    img.save(path)


make_sample(
    "jd-analyzer-ocr/samples/sample-1.png",
    width=1200,
    height=1500,
    margin=90,
    title_size=40,
    body_size=30,
    heading_size=32,
)

make_sample(
    "jd-analyzer-ocr/samples/sample-2.png",
    width=1100,
    height=1800,
    margin=70,
    title_size=32,
    body_size=23,
    heading_size=27,
)
