import { getCollection, type CollectionEntry } from 'astro:content';

export const SITE = {
  title: '기술 블로그',
  author: '엄호연',
  description: '서버 개발을 하면서 겪은 문제와, 그때 왜 그렇게 판단했는지 적는다.',
};

const repository = process.env.GITHUB_REPOSITORY;
export const REPO_URL = repository ? `https://github.com/${repository}` : undefined;

export const getPosts = async (): Promise<CollectionEntry<'posts'>[]> =>
  (await getCollection('posts')).sort((a, b) => a.data.no - b.data.no);
