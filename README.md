# 도구함 — 무료 웹도구 3종

회원가입 없이, 서버 전송 없이 브라우저에서 바로 쓰는 한국어 무료 도구 모음입니다.
GitHub Pages로 서비스되며, 모든 파일 처리는 방문자의 브라우저 안에서만 이뤄집니다.

**사이트**: https://leesangmin-2.github.io/useful-tools/

## 도구

| 도구 | 주소 | 하는 일 |
| --- | --- | --- |
| 🖼️ 사진 모자이크 + 용량 줄이기 | `tools/mosaic.html` | 드래그로 얼굴·번호판 모자이크(픽셀/블러), JPEG·WebP 압축, 원본 대비 용량 비교 |
| 📄 PDF 합치기 · 이미지→PDF | `tools/pdf.html` | PDF 여러 개 순서대로 합치기, JPG·PNG 여러 장을 한 PDF로 |
| 🧮 셀러 마진 계산기 | `tools/margin.html` | 쿠팡·스마트스토어 순이익·마진율·손익분기 ROAS·적정 판매가 역산 |

## 특징

- **서버 없음**: 백엔드도, 업로드 API도 없습니다. 사진·PDF는 `File`/`ArrayBuffer`로 메모리에서만 처리됩니다.
- **비용 0원**: 정적 파일만 호스팅합니다. 유료 API·결제·광고 스크립트가 없습니다.
- **외부 요청 최소화**: 웹폰트·분석 도구 없음. PDF 엔진(pdf-lib)은 `vendor/`에 포함되어 CDN도 부르지 않습니다.
- **반응형**: 안드로이드 폰·아이폰·PC 모두 같은 화면이 맞춰집니다. 모자이크는 터치 드래그 지원.

## 구조

```
index.html              허브(도구 소개·FAQ)
tools/mosaic.html       도구 1
tools/pdf.html          도구 2
tools/margin.html       도구 3
assets/style.css        공통 디자인
assets/common.js        공통 헬퍼(용량 표기, 링크 복사, 토스트)
assets/mosaic.js        도구 1 로직 (Canvas 2D)
assets/pdf.js           도구 2 로직 (pdf-lib)
assets/margin.js        도구 3 로직
vendor/pdf-lib.min.js   pdf-lib 1.17.1 (MIT)
.nojekyll               GitHub Pages가 파일을 그대로 서빙하도록
```

## 기술 메모

- 모자이크는 원본 이미지를 캔버스에 다시 그리고 영역별로 픽셀화(축소 후 확대, 스무딩 끔) 또는
  클리핑+`ctx.filter = blur()`를 적용합니다. 영역을 지워도 원본 화질이 유지됩니다.
- HEIC 등 브라우저가 직접 못 읽는 형식은 브라우저 지원 여부에 따릅니다.
- PDF 병합은 `pdf-lib`의 `copyPages`를 사용하며, 암호화된 PDF는 열 수 없습니다.
- 마진 계산기는 부가세(포함/별도), 플랫폼 수수료 부가세, 광고비를 모두 반영합니다.

## 라이선스

사이트 코드: MIT. `vendor/pdf-lib.min.js`는 pdf-lib(MIT, © Andrew Dillon)입니다.
