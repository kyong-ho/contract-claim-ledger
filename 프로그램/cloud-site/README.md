# 계약청구관리대장 온라인 서버

Cloudflare Worker 형식으로 실행한다. D1은 계약·권한·이력·로그인을 저장하고 R2는 첨부 원본을 저장한다. 소유자 PC의 실행 여부와 독립적이다. 비밀번호·자료 이전 파일은 소스에 포함하지 않는다.

저장소 전체 구조에서 Node.js 24 이상으로 `node scripts/build.mjs`와 `node scripts/test.mjs`를 실행한다. 빌드는 상위 프로그램의 검증 로직과 화면을 함께 묶는다. drizzle의 이미 적용된 파일은 유지하고 이후 변경은 새 파일로 추가한다. 실제 관리자 최초 등록은 별도 ADMIN_SETUP_TOKEN으로 후속 진행한다. 로그인 세션이 만료돼도 자료는 삭제되지 않는다.

아래 내용은 최초 도구의 기본 구조 설명이다. 이 프로젝트는 build.mjs로 화면과 검증 로직을 묶어 worker/index.js를 생성한다.

Use this starter for a static microsite, click counter, or simple internal UI whose state is browser-scoped. It has no dependencies and needs no install.

Edit `worker/index.js`, then publish through the Sites hosting workflow with this starter's build and validation in `commands`.

The build copies only `worker/index.js` and `.openai/hosting.json`. Do not add standalone asset files. Embed any essential raster bytes in `worker/index.js` and serve or reference them as a data URL.

Pass these argument arrays as `commands`:

```json
[
  ["bash", "scripts/build.sh"],
  ["node", "scripts/validate-artifact.mjs"]
]
```

The deterministic build produces:

```text
dist/
├── .openai/
│   └── hosting.json
└── server/
    └── index.js
```

`dist/server/index.js` is an ES module with a default export containing `fetch(request, env, ctx)`. Edit `worker/index.js`, not the generated file under `dist/`.
