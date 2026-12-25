import { getCollection, type CollectionEntry } from 'astro:content';
import { CATEGORIES } from './categories';

export const SITE = {
  title: '기술 블로그',
  author: '엄호연',
  description: '서비스가 커지면서 백엔드와 데이터베이스, AI 에이전트에서 마주한 문제와 해결 과정을 기록합니다.',
};

const repository = process.env.GITHUB_REPOSITORY;
export const REPO_URL = repository ? `https://github.com/${repository}` : undefined;

export type Post = CollectionEntry<'posts'>;
export const getPosts = async (): Promise<Post[]> =>
  (await getCollection('posts')).sort((a, b) => a.data.no - b.data.no);

const bySubject = (posts: Post[]) =>
  [...Map.groupBy(posts, ({ data }) => data.subject)].map(([name, posts]) => ({ name, id: name?.replaceAll(' ', '-'), posts }));

/** 카테고리마다 글과 주제를 묶는다. 주제는 글의 번호 순서대로 나온다. */
export const getMenu = async () => {
  const posts = await getPosts();
  return Object.entries(CATEGORIES)
    .map(([id, category]) => ({ id, ...category, posts: posts.filter(({ data }) => data.category === id) }))
    .filter(({ posts }) => posts.length)
    .map((category) => ({ ...category, subjects: bySubject(category.posts) }));
};
