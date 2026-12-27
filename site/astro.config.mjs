import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import { diagrams } from './diagrams.mjs';

// GitHub Actions에서는 저장소 소유자로 주소가 정해진다. 로컬에서는 미리보기 주소를 쓴다.
const owner = process.env.GITHUB_REPOSITORY_OWNER;

export default defineConfig({
  site: owner ? `https://${owner.toLowerCase()}.github.io` : 'http://localhost:4321',
  markdown: {
    // 표에 넣은 JSON의 따옴표가 둥근 따옴표로 바뀌지 않게 한다.
    processor: satteri({ features: { smartPunctuation: false }, mdastPlugins: [diagrams] }),
    // yaml을 미리 읽어 둬야 마크다운 코드의 머리말이 빌드할 때마다 같은 색으로 나온다.
    shikiConfig: { langs: ['yaml'], themes: { light: 'github-light', dark: 'github-dark' } },
  },
});
