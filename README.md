# YouTube Subtitle Downloader

유튜브 동영상의 영어 자막을 다운로드할 수 있는 웹 애플리케이션입니다.

![Screenshot](https://img.shields.io/badge/YouTube-Subtitle%20Downloader-purple?style=for-the-badge&logo=youtube)

## Features

- 🎬 YouTube URL 입력으로 간편한 자막 추출
- 📝 타임스탬프 포함/미포함 형식 지원
- 📋 클립보드 복사 기능
- 💾 텍스트 파일 다운로드
- 🎨 모던한 다크 테마 UI

## Tech Stack

### Backend
- Node.js + Express
- youtube-transcript 패키지

### Frontend
- React 18 + TypeScript
- Vite
- Radix UI 컴포넌트

## Getting Started

### Prerequisites

- Node.js 22.14.0 이상

### Installation

1. Backend 설치 및 실행:
```bash
cd backend
npm install
npm run dev
```

2. Frontend 설치 및 실행 (새 터미널):
```bash
cd frontend
npm install
npm run dev
```

3. 브라우저에서 http://localhost:5173 접속

## Usage

1. YouTube 동영상 URL을 입력창에 붙여넣기
2. "Get Subtitles" 버튼 클릭
3. 추출된 자막을 확인하고 복사하거나 다운로드

## Supported URL Formats

- `https://www.youtube.com/watch?v=VIDEO_ID`
- `https://youtu.be/VIDEO_ID`
- `https://www.youtube.com/embed/VIDEO_ID`
- 직접 Video ID 입력

## Notes

- 영어 자막이 있는 동영상만 지원됩니다
- 자막이 비활성화된 동영상은 추출할 수 없습니다

